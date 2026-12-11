import { For, Show, createMemo, createSignal } from "solid-js"
import { createStore } from "solid-js/store"
import { usePlugin } from "@opencode/plugin/gui"
import { Market } from "../contract"
import type { definition } from "./definition"

/** A plugin installed in the app, as Extensions > Plugins lists it, beside the market's catalog. */
export function InstalledPlugins() {
  const ctx = usePlugin<typeof definition>()
  const market = ctx.main(Market)

  const [configured, setConfigured] = createSignal<string[]>([])
  const [error, setError] = createSignal("")
  const [file, setFile] = createSignal("")
  const [loaded, setLoaded] = createStore({ done: false })

  const sync = async () => {
    try {
      const [names, path] = await Promise.all([market.installed(), market.configPath()])
      setConfigured([...names])
      setFile(path)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      setLoaded("done", true)
    }
  }

  if (!loaded.done && !error()) void sync()

  const entries = createMemo(() => configured().filter((name) => !name.startsWith("-")))

  return (
    <ctx.ui.SettingsSection title={ctx.t("installed.section")}>
      <ctx.ui.SettingsRow
        id="market-config"
        title={ctx.t("config.open")}
        description={file() || ctx.t("config.show")}
      >
        <ctx.ui.Button size="small" variant="neutral" onClick={() => void sync()} busy={!loaded.done}>
          {ctx.t("reload")}
        </ctx.ui.Button>
      </ctx.ui.SettingsRow>

      <Show when={error()}>
        <ctx.ui.SettingsRow id="market-error" title={ctx.t("error.title")} description={error()} />
      </Show>

      <Show when={loaded.done && entries().length === 0 && !error()}>
        <ctx.ui.SettingsRow id="market-empty" title={ctx.t("installed.none")} />
      </Show>

      <For each={entries()}>
        {(name) => (
          <ctx.ui.SettingsRow
            id={`market-installed-${name}`}
            title={name}
            description={ctx.t("plugins.restart")}
          >
            <ctx.ui.Button
              size="small"
              variant="ghost"
              onClick={() => market.copy({ text: `opencode plugin remove ${name}` })}
            >
              {ctx.t("copy.name")}
            </ctx.ui.Button>
          </ctx.ui.SettingsRow>
        )}
      </For>
    </ctx.ui.SettingsSection>
  )
}
