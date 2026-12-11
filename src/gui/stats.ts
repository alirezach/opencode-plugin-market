export type SortKey = "updated" | "stars" | "downloads"

export interface Sortable {
  updated: string
  stars?: number
  downloads?: number
}

export const formatCount = (value?: number) => {
  if (typeof value !== "number") return "–"
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}m`
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}k`
  return String(value)
}

/** Unknown stats sort last, so a failed API request never pushes a package to the top. */
export const sortEntries = <T extends Sortable>(entries: T[], key: SortKey) =>
  [...entries].sort((left, right) => {
    if (key === "stars") return (right.stars ?? -1) - (left.stars ?? -1)
    if (key === "downloads") return (right.downloads ?? -1) - (left.downloads ?? -1)
    return right.updated.localeCompare(left.updated)
  })
