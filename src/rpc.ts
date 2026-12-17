import { Rpc } from "@opencode/plugin/rpc"

const text = { type: "string" as const }
const flag = { type: "boolean" as const }
const number = { type: "number" as const }
const nullableText = { type: ["string", "null"] as const }
const strings = { type: "array" as const, items: text }
const loose = { type: "object" as const, additionalProperties: true }

const catalogOutput = {
  type: "object" as const,
  properties: {
    entries: { type: "array" as const, items: loose },
    cursor: nullableText,
    empty: strings,
  },
  required: ["entries", "cursor", "empty"],
}

const packageInput = {
  type: "object" as const,
  properties: { package: text },
  required: ["package"],
  additionalProperties: false,
}

/** Bridge between the new Psychoscript GUI and the Node-side catalog/install logic. */
export const Market = Rpc.define({
  id: "market",
  methods: {
    search: {
      input: {
        type: "object",
        properties: { query: text, limit: number },
        required: ["query", "limit"],
        additionalProperties: false,
      },
      output: catalogOutput,
    },
    searchSkills: {
      input: {
        type: "object",
        properties: { query: text, limit: number },
        required: ["query", "limit"],
        additionalProperties: false,
      },
      output: catalogOutput,
    },
    installed: {
      input: { type: "object", additionalProperties: false },
      output: { type: "object", properties: { plugins: strings }, required: ["plugins"] },
    },
    install: { input: packageInput, output: loose },
    remove: { input: packageInput, output: loose },
    installSkill: { input: packageInput, output: loose },
    configPath: {
      input: { type: "object", additionalProperties: false },
      output: { type: "object", properties: { file: text }, required: ["file"] },
    },
  },
  events: {},
})
