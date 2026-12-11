import { execFile } from "node:child_process"
import type { Dirent } from "node:fs"
import { cp, mkdir, mkdtemp, readdir, rm } from "node:fs/promises"
import { homedir, tmpdir } from "node:os"
import { basename, join } from "node:path"
import { promisify } from "node:util"
import { PACKAGE } from "./manage"

const run = promisify(execFile)

export interface SkillResult {
  ok: boolean
  message: string
  ids: string[]
}

interface FoundSkill {
  id: string
  path: string
  directory: boolean
}

const skillId = (value: string) =>
  basename(value)
    .replace(/\.md$/i, "")
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64) || "skill"

/** Find root-level markdown skills and nested directories containing SKILL.md. */
const findSkills = async (root: string, depth = 0): Promise<FoundSkill[]> => {
  if (depth > 6) return []

  let entries: Dirent[]
  try {
    entries = await readdir(root, { withFileTypes: true }) as Dirent[]
  } catch {
    return []
  }

  const skills: FoundSkill[] = []
  const nested = entries.some((entry) => entry.isFile() && entry.name === "SKILL.md")

  if (nested) return [{ id: skillId(basename(root)), path: root, directory: true }]

  for (const entry of entries) {
    if (entry.name.startsWith(".") || entry.name === "node_modules") continue

    if (entry.isFile() && /\.md$/i.test(entry.name) && !/^readme$/i.test(entry.name.replace(/\.md$/i, ""))) {
      skills.push({ id: skillId(entry.name), path: join(root, entry.name), directory: false })
    } else if (entry.isDirectory() && depth < 6) {
      skills.push(...(await findSkills(join(root, entry.name), depth + 1)))
    }
  }

  return skills
}

const skillsDir = () => join(process.env.XDG_CONFIG_HOME || join(homedir(), ".config"), "opencode", "skills")

/**
 * Download a skill package with npm and copy its SKILL.md (and any supporting files) into the global skills
 * directory, where OpenCode discovers it on the next config reload.
 */
export const installSkill = async (packageName: string): Promise<SkillResult> => {
  if (!PACKAGE.test(packageName)) return { ok: false, message: `"${packageName}" is not an npm package name.`, ids: [] }

  const temp = await mkdtemp(join(tmpdir(), "opencode-market-skill-"))

  try {
    await run("npm", ["install", "--no-save", "--no-audit", "--no-fund", "--prefix", temp, packageName], {
      timeout: 180_000,
      maxBuffer: 4 * 1024 * 1024,
      shell: process.platform === "win32",
    })

    // Strip an optional version suffix but keep a leading npm scope (`@scope/pkg@1.2.0` -> `@scope/pkg`).
    const at = packageName.lastIndexOf("@")
    const nameOnly = at > 0 ? packageName.slice(0, at) : packageName
    const root = join(temp, "node_modules", ...nameOnly.split("/"))
    const found = await findSkills(root)
    if (!found.length) return { ok: false, message: `No SKILL.md or skill markdown found in ${packageName}.`, ids: [] }

    const target = skillsDir()
    await mkdir(target, { recursive: true })

    for (const skill of found) {
      const destination = join(target, skill.id)
      await rm(destination, { recursive: true, force: true })
      if (skill.directory) {
        await cp(skill.path, destination, { recursive: true })
      } else {
        await mkdir(destination, { recursive: true })
        await cp(skill.path, join(destination, "SKILL.md"))
      }
    }

    const ids = found.map((skill) => skill.id)
    return { ok: true, message: `Installed ${ids.join(", ")} from ${packageName}. OpenCode reloads skills on config save.`, ids }
  } catch (error) {
    const failure = error as { stdout?: string; stderr?: string; message?: string }
    return {
      ok: false,
      message: [failure.stdout, failure.stderr, failure.message].filter(Boolean).join("\n").trim() || String(error),
      ids: [],
    }
  } finally {
    await rm(temp, { recursive: true, force: true })
  }
}
