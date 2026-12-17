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
  downloads?: number
  stars?: number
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

const getJson = async <T>(url: string, headers: Record<string, string> = { accept: "application/json" }) => {
  const response = await fetch(url, {
    headers,
    signal: AbortSignal.timeout(TIMEOUT),
  })

  if (!response.ok) throw new Error(`registry answered ${response.status}`)

  return (await response.json()) as T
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

const STAR_TTL = 60 * 60 * 1000
const MAX_STAR_LOOKUPS = 20
const starCache = new Map<string, { stars: number; at: number }>()

const githubRepo = (links?: CatalogEntry["links"]) => {
  const source = links?.repository ?? links?.homepage ?? ""
  const match = source.match(/github\.com[:/]([^/]+)\/([^/#?.]+)/i)
  return match ? `${match[1]}/${match[2].replace(/\.git$/i, "")}` : undefined
}

const DOWNLOADS = "https://api.npmjs.org/downloads/point/last-month"

/** npm's bulk endpoint rejects scoped names, so unscoped packages go in batches and scoped ones one by one. */
const fetchDownloads = async (entries: CatalogEntry[]) => {
  const names = [...new Set(entries.map((entry) => entry.name))]
  const values = new Map<string, number>()

  const plain = names.filter((name) => !name.startsWith("@"))
  for (let index = 0; index < plain.length; index += 20) {
    try {
      const data = await getJson<Record<string, unknown>>(`${DOWNLOADS}/${plain.slice(index, index + 20).join(",")}`)
      // A single name answers with a flat { downloads, package } object instead of a name-keyed map.
      const single = data as { downloads?: number; package?: string }
      if (typeof single.downloads === "number" && single.package) values.set(single.package, single.downloads)
      else {
        for (const [name, value] of Object.entries(data)) {
          const count = (value as { downloads?: number })?.downloads
          if (typeof count === "number") values.set(name, count)
        }
      }
    } catch {
      // Download stats are decorative; a failed request leaves them blank.
    }
  }

  const scoped = names.filter((name) => name.startsWith("@")).slice(0, 60)
  for (let index = 0; index < scoped.length; index += 8) {
    await Promise.allSettled(
      scoped.slice(index, index + 8).map(async (name) => {
        try {
          const data = await getJson<{ downloads?: number }>(`${DOWNLOADS}/${encodeURIComponent(name)}`)
          if (typeof data.downloads === "number") values.set(name, data.downloads)
        } catch {
          // Leave unknown counts blank.
        }
      }),
    )
  }

  for (const entry of entries) {
    const value = values.get(entry.name)
    if (value !== undefined) entry.downloads = value
  }
}

/** GitHub stars, cached per process. Anonymous access is rate limited, so only the first few repos are fetched. */
const fetchStars = async (entries: CatalogEntry[]) => {
  const repos: string[] = []
  for (const entry of entries) {
    const repo = githubRepo(entry.links)
    if (repo && !repos.includes(repo)) repos.push(repo)
    if (repos.length >= MAX_STAR_LOOKUPS) break
  }

  const headers: Record<string, string> = { accept: "application/vnd.github+json" }
  if (process.env.GITHUB_TOKEN) headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`

  const pending = repos.filter((repo) => {
    const cached = starCache.get(repo)
    return !cached || Date.now() - cached.at > STAR_TTL
  })

  for (let index = 0; index < pending.length; index += 5) {
    await Promise.allSettled(
      pending.slice(index, index + 5).map(async (repo) => {
        try {
          const data = await getJson<{ stargazers_count?: number }>(`https://api.github.com/repos/${repo}`, headers)
          if (typeof data.stargazers_count === "number") starCache.set(repo, { stars: data.stargazers_count, at: Date.now() })
        } catch {
          // No repository, private, or rate limited: leave stars blank.
        }
      }),
    )
  }

  for (const entry of entries) {
    const cached = githubRepo(entry.links) ? starCache.get(githubRepo(entry.links)!) : undefined
    if (cached) entry.stars = cached.stars
  }
}

const enrich = async (entries: CatalogEntry[]) => {
  await Promise.allSettled([fetchDownloads(entries), fetchStars(entries)])
  return entries
}

const searchCatalog = async (query: string, limit: number, keywords: readonly string[]) => {
  const text = query.trim()
  const from = Math.max(0, Math.min(limit, 250))

  // An empty query is a browse: one search per keyword, newest first.
  if (!text) {
    const bodies = await Promise.allSettled(
      keywords.map((keyword) => getJson<NpmSearchBody>(`${REGISTRY}/-/v1/search?text=keywords:${keyword}&size=100`)),
    )

    return {
      entries: await enrich(
        merge(bodies.flatMap((body) => (body.status === "fulfilled" ? [catalogEntry(body.value)] : []))).slice(
          0,
          limit > 0 ? limit : 30,
        ),
      ),
      cursor: null,
      empty: keywords.filter((_, index) => bodies[index]?.status === "rejected"),
    }
  }

  // Scope npm's relevance search to one family of packages, so "auth" does not find every auth library.
  const url = `${REGISTRY}/-/v1/search?text=${encodeURIComponent(`keywords:${keywords[0]} ${text}`)}&size=50&from=${from}`
  const body = await getJson<NpmSearchBody>(url)
  const entries = await enrich(catalogEntry(body))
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
