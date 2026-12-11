import { execFile } from "node:child_process"
import { mkdir, writeFile } from "node:fs/promises"
import { homedir } from "node:os"
import { dirname, join } from "node:path"
import { promisify } from "node:util"
import { configured, readConfig } from "./npm"

const run = promisify(execFile)
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

// Only npm package names, optionally versioned: what `opencode plugin add` accepts and the config can hold.
export const PACKAGE = /^(@[a-z0-9][\w.~-]*\/)?[a-z0-9][\w.~-]*(\/[a-z0-9][\w.~-]*)?(@[\w.^~<>=|*+ -]+)?$/i

export interface Change {
  file: string
  added: boolean
  alreadyPresent: boolean
}

export interface Outcome {
  ok: boolean
  /** True only when OpenCode's active plugin list contains this package with a real id/version. */
  active: boolean
  message: string
  change: Change
}

const outcome = (
  ok: boolean,
  message: string,
  change: Change = { file: "", added: false, alreadyPresent: false },
  active = false,
): Outcome => ({ ok, active, message, change })

/** Locations of the CLI bundled with the desktop app, since it is not always on PATH. */
const bundledCli = () =>
  [
    "/opt/OpenCode/resources/opencode-cli",
    "/usr/share/OpenCode/resources/opencode-cli",
    join(homedir(), ".local", "bin", "opencode"),
    "/Applications/OpenCode.app/Contents/Resources/opencode-cli",
    process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, "OpenCode", "resources", "opencode-cli.exe") : "",
  ].filter(Boolean)

let cachedCli: string | undefined

/** First executable CLI: explicit override, PATH, then the app's bundled binary. */
export const resolveCli = async (): Promise<string | undefined> => {
  if (cachedCli) return cachedCli

  for (const candidate of [process.env.OPENCODE_CLI || "", "opencode", ...bundledCli()]) {
    if (!candidate) continue
    try {
      await run(candidate, ["--version"], { timeout: 8_000, maxBuffer: 1024 * 1024, shell: process.platform === "win32" })
      cachedCli = candidate
      return candidate
    } catch {
      // Not runnable; try the next location.
    }
  }
  return undefined
}

/** Runs `opencode plugin <action> <package>` through a CLI we have proven is executable. */
const runCli = async (packageName: string, action: "add" | "remove") => {
  const cli = await resolveCli()
  if (!cli) return { ok: false, missing: true, message: "The opencode CLI was not found." }

  try {
    const { stdout, stderr } = await run(cli, ["plugin", action, packageName], {
      shell: process.platform === "win32",
      timeout: 180_000,
      maxBuffer: 4 * 1024 * 1024,
    })
    return { ok: true, missing: false, message: [stdout, stderr].filter(Boolean).join("\n").trim() }
  } catch (error) {
    const failure = error as { stdout?: string; stderr?: string; message?: string }
    return {
      ok: false,
      missing: failure.message?.includes("ENOENT") ?? false,
      message: [failure.stdout, failure.stderr, failure.message].filter(Boolean).join("\n").trim(),
    }
  }
}

/** Parse the `ID / VERSION / SOURCE` table from `opencode plugin list`. */
const rows = (stdout: string) =>
  stdout
    .split("\n")
    .slice(1)
    .map((line) => line.trim().split(/\s{2,}/))
    .filter((columns) => columns.length >= 3)

/** A row means "active" only when it has a real id and version (V1 plugins show `-`). */
const isActiveRow = (columns: string[], packageName: string) => {
  const [id, version, source] = columns
  const name = source.replace(/@[\d.^~<>=|*+-]+$/, "")
  return (name === packageName || name.startsWith(`${packageName}@`)) && id !== "-" && version !== "-" && !!id
}

/** Wait for the config watcher to load the package after the config write. */
const verifyActive = async (packageName: string) => {
  const cli = await resolveCli()
  if (!cli) return false

  for (let attempt = 0; attempt < 12; attempt++) {
    try {
      const { stdout } = await run(cli, ["plugin", "list"], { timeout: 15_000, maxBuffer: 4 * 1024 * 1024 })
      if (rows(stdout).some((columns) => isActiveRow(columns, packageName))) return true
    } catch {
      // A transient CLI failure is not proof of activation; check again.
    }
    await sleep(400)
  }
  return false
}

/** Adds or removes the package in `plugins`, so the change survives even when the CLI step fails. */
const editConfig = async (packageName: string, add: boolean): Promise<{ change: Change; edited: boolean }> => {
  const { file, data } = await readConfig()
  const current = Array.isArray(data.plugins) ? (data.plugins as unknown[]) : []
  const present = configured(current, packageName)
  const change = { file, added: !present && add, alreadyPresent: present }

  if (add === present) return { change, edited: false }

  data.plugins = add ? [...current, packageName] : current.filter((entry) => !configured([entry], packageName))
  await mkdir(dirname(file), { recursive: true })
  await writeFile(file, `${JSON.stringify(data, null, 2)}\n`, "utf8")

  return { change, edited: true }
}

export const install = async (packageName: string): Promise<Outcome> => {
  if (!PACKAGE.test(packageName)) return outcome(false, `"${packageName}" is not an npm package name the market can install.`)

  // The CLI installs; the config entry activates it. Both run, so a missing CLI still leaves a working entry.
  const cli = await runCli(packageName, "add")
  const { change } = await editConfig(packageName, true)
  const active = await verifyActive(packageName)

  if (active) {
    const detail = cli.ok ? cli.message : `Added to ${change.file}. ${cli.message}`
    return outcome(true, [detail, `${packageName} is active.`].filter(Boolean).join("\n").trim(), change, true)
  }

  return outcome(
    false,
    `${packageName} was added to ${change.file}, but OpenCode did not activate it.\n\n${cli.message}\n\n` +
      "OpenCode V2 requires a default Plugin.define({ id, setup }) export. A V1-only plugin stays inactive until it is ported.",
    change,
    false,
  )
}

export const remove = async (packageName: string): Promise<Outcome> => {
  if (!PACKAGE.test(packageName)) return outcome(false, `"${packageName}" is not an npm package name.`)

  const cli = await runCli(packageName, "remove")
  const { change, edited } = await editConfig(packageName, false)
  const active = await verifyActive(packageName)

  if (active) return outcome(false, `${packageName} is still active in OpenCode.`, change, true)
  if (cli.ok) return outcome(true, `${edited ? `Removed from ${change.file}. ` : ""}${cli.message}`.trim() || "Removed.", change)
  if (cli.missing) return outcome(true, `Removed from ${change.file}.`, change)

  return outcome(false, `Removed from ${change.file}, but the uninstall did not finish.\n\n${cli.message}`, change)
}
