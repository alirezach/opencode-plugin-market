import type { Plugin } from "@opencode/plugin/gui"
import { Command, Panel, SettingsPage, type PanelTab } from "@opencode/plugin/gui"
import { MarketPage } from "./Page"
import type { definition } from "./definition"

const tab: PanelTab = {
  id: "catalog",
  get title() {
    return "Market"
  },
  closable: "compact",
}

export const setup: Plugin.Setup<typeof definition> = (ctx) => {
  ctx.add(SettingsPage, {
    id: "market",
    icon: "extensions",
    get title() {
      return ctx.t("title")
    },
    get entries() {
      return [
        {
          id: "market",
          title: ctx.t("title"),
          description: ctx.t("description"),
          keywords: "plugin skill marketplace npm extensions instructions",
        },
        { id: "market-config", title: ctx.t("config.open"), keywords: "config json plugins installed" },
      ]
    },
    render: (input) => <MarketPage highlight={input.target} />,
  })

  ctx.add(Command, (): Command => ({
    id: "open",
    title: ctx.t("command.open"),
    keywords: "plugin market npm install extension",
    group: ctx.t("title"),
    section: "general",
    featured: true,
    slash: { name: "market" },
    run: () => ctx.layout.settings("market"),
  }))

  ctx.add(Panel, {
    id: "catalog",
    region: "side",
    width: 420,
    mobile: {
      get title() {
        return ctx.t("title")
      },
      order: 50,
      kind: "menu",
      icon: "extensions",
    },
    list: (input) => (input.open.includes("catalog") ? [tab] : []),
    render: () => <MarketPage />,
  })
}
