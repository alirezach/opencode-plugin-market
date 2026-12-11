import { createSignal } from "solid-js"
import { usePlugin } from "@opencode/plugin/gui"
import { Market } from "../contract"
import type { definition } from "./definition"
import { formatDate } from "./Marketplace"
import { SortBar } from "./SortBar"
import { formatCount, sortEntries, type SortKey } from "./stats"

type Entry = {
  name: string
  version: string
  description: string
  updated: string
  links?: { npm?: string; homepage?: string; repository?: string }
  stars?: number
  downloads?: number
}

/** npm packages tagged opencode-skill: browse, search, and copy their instructions into OpenCode. */
export function SkillCatalog() {
  const ctx = usePlugin<typeof definition>()
  const market = ctx.main(Market)

  const [query, setQuery] = createSignal("")
  const [entries, setEntries] = createSignal<Entry[]>([])
  const [cursor, setCursor] = createSignal<string | null>(null)
  const [error, setError] = createSignal("")
  const [busy, setBusy] = createSignal("")
  const [loading, setLoading] = createSignal(false)
  const [sort, setSort] = createSignal<SortKey>("updated")

  let latest = 0

  const load = async (text: string, from: string | null, append: boolean) => {
    const ticket = ++latest
    setLoading(true)
    setError("")

    try {
      const page = await market.searchSkills({ query: text, limit: from ? Number(from) : 0 })
      if (ticket !== latest) return

      setEntries((current) => {
        const next = append ? [...current, ...page.entries] : page.entries
        const byName = new Map(next.map((entry) => [entry.name, entry]))
        return [...byName.values()]
      })
      setCursor(page.cursor)
    } catch (cause) {
      if (ticket === latest) setError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      if (ticket === latest) setLoading(false)
    }
  }

  if (entries().length === 0 && !loading()) void load("", null, false)

  const search = (text: string) => {
    setQuery(text)
    setEntries([])
    setCursor(null)
    void load(text, null, false)
  }

  const more = () => {
    if (cursor()) void load(query(), cursor(), true)
  }

  const install = async (entry: Entry) => {
    const confirmed = await ctx.dialogs.confirm({
      title: ctx.t("confirm.install.title"),
      description: ctx.t("confirm.install.body", { name: entry.name, file: "~/.config/opencode/skills" }),
      confirm: ctx.t("confirm.install.ok"),
    })
    if (!confirmed) return

    setBusy(entry.name)
    const handle = ctx.toast.show({ variant: "loading", title: ctx.t("installing.skill"), persistent: true })

    try {
      const result = await market.installSkill({ package: entry.name })
      handle.dismiss()
      ctx.toast.show({
        variant: result.ok ? "success" : "error",
        title: result.ok ? ctx.t("done.skill", { name: entry.name }) : ctx.t("error.title"),
        description: result.ok ? undefined : result.message,
        ...(result.ok ? {} : { duration: 12_000 }),
      })
    } catch (cause) {
      handle.dismiss()
      ctx.toast.show({ variant: "error", title: ctx.t("error.title"), description: String(cause) })
    } finally {
      setBusy("")
    }
  }

  return (
    <div class="market">
      <p class="market-note">{ctx.t("skills.note")}</p>

      <div class="market-search">
        <ctx.ui.TextInput
          label={ctx.t("search.label")}
          placeholder={ctx.t("search.placeholder")}
          type="search"
          value={query()}
          onInput={(value) => {
            setQuery(value)
            window.clearTimeout((window as unknown as { marketSkillTimer?: number }).marketSkillTimer)
            ;(window as unknown as { marketSkillTimer?: number }).marketSkillTimer = window.setTimeout(
              () => search(value),
              300,
            )
          }}
        />
        <ctx.ui.IconButton icon="refresh" label={ctx.t("reload")} busy={loading()} onClick={() => search(query())} />
      </div>

      <SortBar value={sort()} onChange={setSort} />

      <p class="market-note">
        {query().trim() ? ctx.t("search.results") : ctx.t("search.skills.browse")}
      </p>

      {error() ? (
        <div class="market-error" role="alert">
          <span>
            {ctx.t("search.failed")}: {error()}
          </span>
          <ctx.ui.Button size="small" onClick={() => search(query())}>
            {ctx.t("search.retry")}
          </ctx.ui.Button>
        </div>
      ) : null}

      {loading() && entries().length === 0 ? <p class="market-note">{ctx.t("search.loading")}</p> : null}
      {!loading() && !error() && entries().length === 0 ? <p class="market-note">{ctx.t("search.empty")}</p> : null}

      <ul class="market-list">
        {sortEntries(entries(), sort()).map((entry) => (
          <li class="market-item">
            <div class="market-head">
              <span class="market-name">{entry.name}</span>
              <span class="market-version">{entry.version}</span>
            </div>
            <p class="market-description">{entry.description}</p>
            <div class="market-foot">
              <span class="market-date">{formatDate(entry.updated)}</span>
              <span class="market-stats">★ {formatCount(entry.stars)} · ⬇ {formatCount(entry.downloads)}</span>
              <div class="market-actions">
                {entry.links?.npm ? (
                  <ctx.ui.Button size="small" variant="ghost" onClick={() => market.openExternal({ url: entry.links!.npm! })}>
                    {ctx.t("open.npm")}
                  </ctx.ui.Button>
                ) : null}
                {entry.links?.repository ? (
                  <ctx.ui.Button
                    size="small"
                    variant="ghost"
                    onClick={() => market.openExternal({ url: entry.links!.repository! })}
                  >
                    {ctx.t("open.repo")}
                  </ctx.ui.Button>
                ) : null}
                <ctx.ui.Button
                  size="small"
                  variant="contrast"
                  busy={busy() === entry.name}
                  disabled={!!busy()}
                  onClick={() => install(entry)}
                >
                  {ctx.t("install.skill")}
                </ctx.ui.Button>
              </div>
            </div>
          </li>
        ))}
      </ul>

      {cursor() ? (
        <div class="market-more">
          <ctx.ui.Button size="small" busy={loading()} onClick={more}>
            {ctx.t("search.more")}
          </ctx.ui.Button>
        </div>
      ) : null}
    </div>
  )
}
