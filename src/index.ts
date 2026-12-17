import { Plugin } from "@opencode/plugin"
import { Market } from "./rpc"
import { readConfig, search, searchSkills } from "./main/npm"
import { install, remove } from "./main/manage"
import { installSkill } from "./main/skills"

const installed = async () => {
  const { data } = await readConfig()
  return Array.isArray(data.plugins)
    ? data.plugins.flatMap((entry) => {
        if (typeof entry === "string") return [entry]
        if (entry && typeof entry === "object" && typeof (entry as { package?: unknown }).package === "string")
          return [(entry as { package: string }).package]
        return []
      })
    : []
}

export default Plugin.define({
  id: "market",
  async setup(ctx) {
    await ctx.rpc.register(Market, {
      search: async (input) => {
        const { query, limit } = input as { query: string; limit: number }
        return search(query, limit)
      },
      searchSkills: async (input) => {
        const { query, limit } = input as { query: string; limit: number }
        return searchSkills(query, limit)
      },
      installed: async () => ({ plugins: await installed() }),
      install: async (input) => install((input as { package: string }).package),
      remove: async (input) => remove((input as { package: string }).package),
      installSkill: async (input) => installSkill((input as { package: string }).package),
      configPath: async () => ({ file: (await readConfig()).file }),
    })
  },
})
