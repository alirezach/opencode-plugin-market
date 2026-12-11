import { Market } from "../contract"
import { readConfig, search, searchSkills } from "./npm"
import { install, remove } from "./manage"
import { installSkill } from "./skills"
import type { Plugin } from "@opencode/plugin/gui"

export const main: Plugin.MainSetup = (ctx) => {
  ctx.provide(Market, {
    search: ({ query, limit }) => search(query, limit),
    searchSkills: ({ query, limit }) => searchSkills(query, limit),

    installed: async () => {
      const { data } = await readConfig()

      return Array.isArray(data.plugins)
        ? data.plugins.flatMap((entry) => {
            if (typeof entry === "string") return [entry]
            if (entry && typeof entry === "object" && typeof (entry as { package?: unknown }).package === "string")
              return [(entry as { package: string }).package]

            return []
          })
        : []
    },

    install: ({ package: packageName }) => install(packageName),
    remove: ({ package: packageName }) => remove(packageName),
    installSkill: ({ package: packageName }) => installSkill(packageName),

    configPath: async () => (await readConfig()).file,

    openExternal: async ({ url }) => {
      // Only http(s): the window must not be able to ask main to open a local file or a custom scheme.
      if (!/^https?:\/\//i.test(url)) return { ok: false, message: "Only http and https links open." }

      const { shell } = await import("electron")
      await shell.openExternal(url)

      return { ok: true, message: "" }
    },

    copy: async ({ text }) => {
      const { clipboard } = await import("electron")
      clipboard.writeText(text)

      return { ok: true, message: "" }
    },
  })
}
