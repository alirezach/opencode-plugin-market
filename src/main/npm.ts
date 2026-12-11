import { execFile } from "node:child_process"
import { existsSync } from "node:fs"
import { mkdir, readFile, writeFile } from "node:fs/promises"
import { homedir } from "node:os"
import { dirname, join } from "node:path"
import { promisify } from "node:util"

const run = promisify(execFile)

// opencode-plugin, plus the older keyword convention some packages still use.
export const KEYWORDS = ["opencode-plugin", "opencode"] as const

// Skill packages use their own keyword family on npm.
export const SKILL_KEYWORDS = ["opencode-skill", "opencode-skills"] as const

const REGISTRY = "https://registry.npmjs.org"
const TIMEOUT = 15_000

export interface CatalogEntry {
  name: string
  version: string
  description: string
  updated: string
  links?: { npm?: string; homepage?: string; repository?: string }
  keywords?: string[]
}

interface NpmSearchBody {
  objects?: {
    package?: {
      name?: string
      version?: string
      description?: string
      date?: string
      links?: CatalogEntry["links"]
      keywords?: string[]
    }
  }[]
  total?: number
  time?: string
}

const catalogEntry = (body: NpmSearchBody) =>
  (body.objects ?? []).flatMap((object) => {
    const pkg = object.package

    if (!pkg?.name || !pkg.version) return []

    return [
      {
        name: pkg.name,
        version: pkg.version,
        description: pkg.description ?? "",
        updated: pkg.date ?? "",
        links: pkg.links,
        keywords: pkg.keywords,
      } satisfies CatalogEntry,
    ]
  })

const getJson = async (url: string) => {
  const response = await fetch(url, {
    headers: { accept: "application/json" },
    signal: AbortSignal.timeout(TIMEOUT),
  })

  if (!response.ok) throw new Error(`npm registry answered ${response.status}`)

  return (await response.json()) as NpmSearchBody
}

/** Dedupe by name, keeping the entry with the newest version. */
const merge = (lists: CatalogEntry[][]) => {
  const byName = new Map<string, CatalogEntry>()

  for (const entry of lists.flat()) {
    const seen = byName.get(entry.name)

    if (!seen || seen.updated < entry.updated) byName.set(entry.name, entry)
  }

  return [...byName.values()].sort((left, right) => right.updated.localeCompare(left.updated))
}

const searchCatalog = async (query: string, limit: number, keywords: readonly string[]) => {
  const text = query.trim()
  const from = Math.max(0, Math.min(limit, 250))

  // An empty query is a browse: one search per keyword, newest first.
  if (!text) {
    const bodies = await Promise.allSettled(keywords.map((keyword) => getJson(`${REGISTRY}/-/v1/search?text=keywords:${keyword}&size=100`)))

    return {
      entries: merge(
        bodies.flatMap((body) => (body.status === "fulfilled" ? [catalogEntry(body.value)] : [])),
      ).slice(0, limit),
      cursor: null,
      empty: keywords.filter((_, index) => bodies[index]?.status === "rejected"),
    }
  }

  // Scope npm's relevance search to one family of packages, so "auth" does not find every auth library.
  const url = `${REGISTRY}/-/v1/search?text=${encodeURIComponent(`keywords:${keywords[0]} ${text}`)}&size=50&from=${from}`
  const body = await getJson(url)
  const entries = catalogEntry(body)
  const next = from + 50

  return { entries, cursor: next < (body.total ?? 0) ? String(next) : null, empty: [] }
}

export const search = (query: string, limit: number) => searchCatalog(query, limit, KEYWORDS)
export const searchSkills = (query: string, limit: number) => searchCatalog(query, limit, SKILL_KEYWORDS)

const configDir = () => join(process.env.XDG_CONFIG_HOME || join(homedir(), ".config"), "opencode")

/** Strips JSONC comments and trailing commas without touching `//` inside a string, e.g. a URL. */
const parseJsonc = (text: string) => {
  let out = ""
  let inString = false
  let escaped = false

  for (let index = 0; index < text.length; index++) {
    const char = text[index]
    const next = text[index + 1]

    if (inString) {
      out += char
      if (escaped) escaped = false
      else if (char === "\\") escaped = true
      else if (char === '"') inString = false
      continue
    }

    if (char === '"') {
      inString = true
      out += char
      continue
    }

    if (char === "/" && next === "/") {
      while (index < text.length && text[index] !== "\n") index++
      out += "\n"
      continue
    }

    if (char === "/" && next === "*") {
      index += 2
      while (index < text.length && !(text[index] === "*" && text[index + 1] === "/")) index++
      index++
      continue
    }

    out += char
  }

  return JSON.parse(out.replace(/,(\s*[}\]])/g, "$1")) as Record<string, unknown>
}

export interface PluginConfig {
  file: string
  data: Record<string, unknown>
}

export const readConfig = async (): Promise<PluginConfig> => {
  for (const name of ["opencode.jsonc", "opencode.json"]) {
    const file = join(configDir(), name)

    if (!existsSync(file)) continue

    try {
      return { file, data: parseJsonc(await readFile(file, "utf8")) as Record<string, unknown> }
    } catch {
      throw new Error(`${name} is not valid JSON, so the market will not edit it. Fix it first.`)
    }
  }

  return { file: join(configDir(), "opencode.json"), data: {} }
}

/** True when the config already loads this package, in any entry form. */
export const configured = (plugins: unknown[], name: string) =>
  plugins.some((entry) => {
    if (typeof entry === "string") return entry === name || entry.startsWith(`${name}@`)

    return !!entry && typeof entry === "object" && (entry as { package?: string }).package === name
  })
