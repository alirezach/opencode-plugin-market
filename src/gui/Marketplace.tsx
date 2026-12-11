import { createSignal } from "solid-js"
import { usePlugin } from "@opencode/plugin/gui"
import { Market } from "../contract"
import type { definition } from "./definition"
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

export const formatDate = (value: string) => {
  const date = new Date(value)

  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString()
}

/** One row of the catalog: what the package is, and the one action that applies to it. */
export function Marketplace() {
  const ctx = usePlugin<typeof definition>()
  const market = ctx.main(Market)

  const [query, setQuery] = createSignal("")
  const [entries, setEntries] = createSignal<Entry[]>([])
  const [cursor, setCursor] = createSignal<string | null>(null)
  const [configured, setConfigured] = createSignal<string[]>([])
  const [dirty, setDirty] = createSignal(true)
  const [error, setError] = createSignal("")
  const [busy, setBusy] = createSignal("")
  const [loading, setLoading] = createSignal(false)
  const [sort, setSort] = createSignal<SortKey>("updated")

  let latest = 0
  let browse = ""

  const refresh = () => setDirty(true)

  const load = async (text: string, from: string | null, append: boolean) => {
    const ticket = ++latest
    setLoading(true)
    setError("")

    try {
      const page = await market.search({ query: text, limit: from ? Number(from) : 0 })
      if (ticket !== latest) return

      setEntries((current) => {
        const next = append ? [...current, ...page.entries] : page.entries
        const byName = new Map(next.map((entry) => [entry.name, entry]))

        return [...byName.values()]
      })
      setCursor(page.cursor)
      browse = from ? browse : page.empty.join(", ")
      refresh()
    } catch (cause) {
      if (ticket === latest) setError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      if (ticket === latest) setLoading(false)
    }
  }

  const search = (text: string) => {
    setQuery(text)
    setEntries([])
    setCursor(null)
    void load(text, null, false)
  }

  const more = () => {
    if (cursor()) void load(query(), cursor(), true)
  }

  const sync = async () => {
    setDirty(false)
    try {
      setConfigured([...(await market.installed())])
    } catch {
      // A config the market cannot read leaves every row installable; the install reports the real problem.
    }
  }

  // First run, and after any change that may have edited the config.
  if (dirty()) {
    void sync()
    if (entries().length === 0 && !loading()) void load("", null, false)
  }

  const isConfigured = (name: string) =>
    configured().some((entry) => entry === name || entry.startsWith(`${name}@`) || entry.startsWith(`${name} `))

  const install = async (entry: Entry) => {
    const confirmed = await ctx.dialogs.confirm({
      title: ctx.t("confirm.install.title"),
      description: ctx.t("confirm.install.body", { name: entry.name, file: "opencode.jsonc" }),
      confirm: ctx.t("confirm.install.ok"),
    })

    if (!confirmed) return

    setBusy(entry.name)
    const handle = ctx.toast.show({ variant: "loading", title: ctx.t("installing"), persistent: true })

    try {
      const result = await market.install({ package: entry.name })
      handle.dismiss()
      refresh()

      ctx.toast.show({
        variant: result.ok ? "success" : "error",
        title: result.ok
          ? ctx.t("done.install", { name: entry.name })
          : result.active
            ? ctx.t("error.inactive")
            : ctx.t("error.title"),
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

  const remove = async (entry: Entry) => {
    const confirmed = await ctx.dialogs.confirm({
      title: ctx.t("confirm.remove.title"),
      description: ctx.t("confirm.remove.body", { name: entry.name, file: "opencode.jsonc" }),
      confirm: ctx.t("confirm.remove.ok"),
      danger: true,
    })

    if (!confirmed) return

    setBusy(entry.name)
    const handle = ctx.toast.show({ variant: "loading", title: ctx.t("installing"), persistent: true })

    try {
      const result = await market.remove({ package: entry.name })
      handle.dismiss()
      refresh()
      ctx.toast.show({
        variant: result.ok ? "success" : "error",
        title: result.ok ? ctx.t("done.remove", { name: entry.name }) : ctx.t("error.title"),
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

  const copyCommand = async (entry: Entry) => {
    await market.copy({ text: `opencode plugin add ${entry.name}` })
    ctx.toast.show({ variant: "success", title: ctx.t("copied") })
  }

  return (
    <div class="market">
      <div class="market-search">
        <ctx.ui.TextInput
          label={ctx.t("search.label")}
          placeholder={ctx.t("search.placeholder")}
          type="search"
          value={query()}
          onInput={(value) => {
            setQuery(value)
            // Typing is debounced by the app's own input; a short wait keeps npm from seeing every keystroke.
            window.clearTimeout((window as unknown as { marketTimer?: number }).marketTimer)
            ;(window as unknown as { marketTimer?: number }).marketTimer = window.setTimeout(
              () => search(value),
              300,
            )
          }}
        />
        <ctx.ui.IconButton
          icon="refresh"
          label={ctx.t("reload")}
          busy={loading()}
          onClick={() => search(query())}
        />
      </div>

      <SortBar value={sort()} onChange={setSort} />

      <p class="market-note">{query().trim() ? ctx.t("search.results") : ctx.t("search.browse")}</p>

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
              {isConfigured(entry.name) ? <span class="market-badge">{ctx.t("installed.badge")}</span> : null}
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
                <ctx.ui.Button size="small" variant="ghost" onClick={() => copyCommand(entry)}>
                  {ctx.t("copy.name")}
                </ctx.ui.Button>
                {isConfigured(entry.name) ? (
                  <ctx.ui.Button
                    size="small"
                    variant="danger"
                    busy={busy() === entry.name}
                    onClick={() => remove(entry)}
                  >
                    {ctx.t("remove")}
                  </ctx.ui.Button>
                ) : (
                  <ctx.ui.Button
                    size="small"
                    variant="contrast"
                    busy={busy() === entry.name}
                    disabled={!!busy()}
                    onClick={() => install(entry)}
                  >
                    {ctx.t("install")}
                  </ctx.ui.Button>
                )}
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
