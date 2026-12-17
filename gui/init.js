const plugin = require("@opencode/plugin")
const ui = require("@opencode/ui")

module.exports = plugin.defineWindow((ctx) => {
  const { Server, Toast, Dialog, Layout, I18n, System } = ctx.services
  const editor = ctx.CreateEditor()
  const changed = ctx.CreateSignal()

  const state = {
    tab: "plugins",
    entries: [],
    cursor: null,
    installed: [],
    error: "",
    loading: false,
    busy: "",
    sort: "updated",
  }

  const T = (key, value) => (value === undefined ? I18n.T(key) : I18n.T(key, { name: value }))

  const formatCount = (value) => {
    if (typeof value !== "number") return "-"
    if (value >= 1000000) return `${(value / 1000000).toFixed(1)}m`
    if (value >= 1000) return `${(value / 1000).toFixed(1)}k`
    return String(value)
  }

  const formatDate = (value) => {
    const date = new Date(value)
    return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString()
  }

  const sorted = () =>
    [...state.entries].sort((a, b) => {
      if (state.sort === "stars") return (b.stars ?? -1) - (a.stars ?? -1)
      if (state.sort === "downloads") return (b.downloads ?? -1) - (a.downloads ?? -1)
      return String(b.updated || "").localeCompare(String(a.updated || ""))
    })

  const rpc = async (method, input) => {
    const res = await Server.RpcAsync("market", method, input || {})
    if (!res.ok) throw new Error(res.error || "RPC failed")
    return res.json
  }

  const load = async () => {
    state.loading = true
    state.error = ""
    changed.Fire()
    try {
      const method = state.tab === "skills" ? "searchSkills" : "search"
      const data = await rpc(method, { query: editor.Text(), limit: 30 })
      state.entries = Array.isArray(data.entries) ? data.entries : []
      state.cursor = data.cursor || null
    } catch (error) {
      state.error = error && error.message ? error.message : String(error)
    } finally {
      state.loading = false
      changed.Fire()
    }
  }

  const loadMore = async () => {
    if (!state.cursor) return
    state.loading = true
    changed.Fire()
    try {
      const method = state.tab === "skills" ? "searchSkills" : "search"
      const data = await rpc(method, { query: editor.Text(), limit: Number(state.cursor) })
      const merged = new Map([...state.entries, ...(Array.isArray(data.entries) ? data.entries : [])].map((entry) => [entry.name, entry]))
      state.entries = [...merged.values()]
      state.cursor = data.cursor || null
    } catch (error) {
      state.error = error && error.message ? error.message : String(error)
    } finally {
      state.loading = false
      changed.Fire()
    }
  }

  const refreshInstalled = async () => {
    try {
      const data = await rpc("installed", {})
      state.installed = Array.isArray(data.plugins) ? data.plugins : []
    } catch {
      state.installed = []
    }
    changed.Fire()
  }

  const install = async (entry, skill) => {
    const ok = await Dialog.ConfirmAsync({
      title: T("confirm.install"),
      body: entry.name,
      confirmLabel: T("confirm.ok"),
    })
    if (!ok) return

    state.busy = entry.name
    changed.Fire()
    try {
      const result = await rpc(skill ? "installSkill" : "install", { package: entry.name })
      if (result.ok) {
        Toast.Success(T(skill ? "done.skill" : "done.install", entry.name), result.message)
        await refreshInstalled()
      } else {
        Toast.Error(T("error.title"), result.message)
      }
    } catch (error) {
      Toast.Error(T("error.title"), error && error.message ? error.message : String(error))
    } finally {
      state.busy = ""
      changed.Fire()
    }
  }

  const remove = async (name) => {
    const ok = await Dialog.ConfirmAsync({
      title: T("confirm.remove"),
      body: name,
      confirmLabel: T("confirm.ok"),
      destructive: true,
    })
    if (!ok) return
    state.busy = name
    changed.Fire()
    try {
      const result = await rpc("remove", { package: name })
      if (result.ok) Toast.Success(T("done.remove", name))
      else Toast.Error(T("error.title"), result.message)
      await refreshInstalled()
    } catch (error) {
      Toast.Error(T("error.title"), error && error.message ? error.message : String(error))
    } finally {
      state.busy = ""
      changed.Fire()
    }
  }

  editor.Changed.Connect((text) => {
    task.delay(0.3, () => {
      if (state.tab !== "installed") void load(text)
    })
  })

  void load()
  void refreshInstalled()

  const tabButton = (view, key, label) =>
    ui.button({
      text: label,
      size: "small",
      pressed: state.tab === key,
      onPress: view.Handler(() => {
        state.tab = key
        changed.Fire()
        if (key !== "installed") void load()
      }),
    })

  const row = (view, entry, skill) =>
    ui.col({ gap: 4, pad: 10, fill: "bg-base", radius: 8 }, [
      ui.row({ gap: 8, wrap: true }, [
        ui.text(entry.name || "", { weight: 600 }),
        ui.text(String(entry.version || ""), { size: 11, color: "text-weak" }),
        state.installed.some((name) => name === entry.name) ? ui.text("In config", { size: 10, color: "text-weak" }) : ui.text(""),
      ]),
      ui.text(entry.description || "", { size: 12, color: "text-weak" }),
      ui.row({ gap: 8, wrap: true }, [
        ui.text(`${formatDate(entry.updated)}   ★ ${formatCount(entry.stars)}   ↓ ${formatCount(entry.downloads)}`, {
          size: 11,
          color: "text-weak",
        }),
        entry.links && entry.links.npm
          ? ui.button({
              text: T("open.npm"),
              size: "small",
              onPress: view.Handler(() => System.OpenExternal(entry.links.npm)),
            })
          : ui.text(""),
        ui.button({
          text: T("install"),
          size: "small",
          loading: state.busy === entry.name,
          onPress: view.Handler(() => void install(entry, skill)),
        }),
      ]),
    ])

  const build = (view) =>
    ui.col({ gap: 12, pad: 12 }, [
      ui.text(T("note"), { size: 11, color: "text-weak" }),
      ui.row({ gap: 4 }, [
        tabButton(view, "plugins", T("tab.plugins")),
        tabButton(view, "skills", T("tab.skills")),
        tabButton(view, "installed", T("tab.installed")),
      ]),
      state.tab === "installed"
        ? ui.col(
            { gap: 6 },
            state.installed.length
              ? state.installed.map((name) =>
                  ui.row({ gap: 8 }, [
                    ui.text(name),
                    ui.button({
                      text: T("remove"),
                      size: "small",
                      loading: state.busy === name,
                      onPress: view.Handler(() => void remove(name)),
                    }),
                  ]),
                )
              : [ui.text(T("installed.none"), { color: "text-weak" })],
          )
        : ui.col({ gap: 10 }, [
            ui.field({ editor, placeholder: T("search.placeholder") }),
            ui.row({ gap: 4, wrap: true }, [
              ui.text(T("sort.label"), { size: 11, color: "text-weak" }),
              ["updated", "stars", "downloads"].map((key) =>
                ui.button({
                  text: T(`sort.${key}`),
                  size: "small",
                  pressed: state.sort === key,
                  onPress: view.Handler(() => {
                    state.sort = key
                    changed.Fire()
                  }),
                }),
              ),
            ]),
            ui.text(state.loading ? T("search.loading") : editor.Text() ? T("search.results") : state.tab === "skills" ? T("search.skills.browse") : T("search.browse"), {
              size: 11,
              color: "text-weak",
            }),
            state.error ? ui.text(`${T("search.failed")}: ${state.error}`, { color: "status-danger", size: 11 }) : ui.text(""),
            ui.col({ gap: 8 }, sorted().map((entry) => row(view, entry, state.tab === "skills"))),
            state.cursor
              ? ui.button({
                  text: T("load.more"),
                  size: "small",
                  loading: state.loading,
                  onPress: view.Handler(() => void loadMore()),
                })
              : ui.text(""),
          ]),
    ])

  ctx.AddCommand({
    id: "open",
    title: T("command.open"),
    group: T("title"),
    section: "general",
    featured: true,
    slash: { name: "market" },
    run: () => Layout.OpenSettings("market"),
  })

  ctx.AddSettingsPage({
    id: "market",
    title: T("title"),
    description: T("description"),
    entries: [
      { id: "market", title: T("title"), description: T("description"), keywords: "plugin skill marketplace npm" },
    ],
    render: (view) =>
      view.Memo("market", `${state.tab}|${state.sort}|${editor.Version()}|${changed.Version()}`, () => build(view)),
  })
})
