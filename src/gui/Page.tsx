import { Show, createSignal } from "solid-js"
import { usePlugin } from "@opencode/plugin/gui"
import { Market } from "../contract"
import { Marketplace } from "./Marketplace"
import { SkillCatalog } from "./SkillCatalog"
import { InstalledPlugins } from "./Installed"
import type { definition } from "./definition"

type Tab = "catalog" | "skills" | "installed"

export function MarketPage(props: { highlight?: string }) {
  const ctx = usePlugin<typeof definition>()
  const [tab, setTab] = createSignal<Tab>("catalog")

  return (
    <ctx.ui.SettingsLayout title={ctx.t("title")} description={ctx.t("description")}>
      <div class="market-tabs" role="tablist">
        <ctx.ui.Button size="small" variant={tab() === "catalog" ? "contrast" : "ghost"} onClick={() => setTab("catalog")}>
          {ctx.t("section.catalog")}
        </ctx.ui.Button>
        <ctx.ui.Button size="small" variant={tab() === "skills" ? "contrast" : "ghost"} onClick={() => setTab("skills")}>
          {ctx.t("section.skills")}
        </ctx.ui.Button>
        <ctx.ui.Button size="small" variant={tab() === "installed" ? "contrast" : "ghost"} onClick={() => setTab("installed")}>
          {ctx.t("installed.section")}
        </ctx.ui.Button>
      </div>

      <Show when={ctx.app.platform === "desktop"} fallback={<p class="market-note">{ctx.t("off.body")}</p>}>
        <Show when={tab() !== "installed"} fallback={<InstalledPlugins />}>
          <Show
            when={tab() === "skills"}
            fallback={
              <ctx.ui.SettingsSection title={ctx.t("section.catalog")}>
                <Marketplace />
              </ctx.ui.SettingsSection>
            }
          >
            <ctx.ui.SettingsSection title={ctx.t("section.skills")}>
              <SkillCatalog />
            </ctx.ui.SettingsSection>
          </Show>
        </Show>
      </Show>
    </ctx.ui.SettingsLayout>
  )
}
