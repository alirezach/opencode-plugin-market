import { Schema } from "effect"
import { Ipc } from "@opencode/plugin/gui"

const CatalogEntry = Schema.Struct({
  name: Schema.String,
  version: Schema.String,
  description: Schema.String,
  updated: Schema.String,
  links: Schema.optional(
    Schema.Struct({
      npm: Schema.optional(Schema.String),
      homepage: Schema.optional(Schema.String),
      repository: Schema.optional(Schema.String),
    }),
  ),
  keywords: Schema.optional(Schema.Array(Schema.String)),
})

const ConfigChange = Schema.Struct({
  file: Schema.String,
  added: Schema.Boolean,
  alreadyPresent: Schema.Boolean,
})

const Result = Schema.Struct({
  ok: Schema.Boolean,
  message: Schema.String,
})

/** Everything the window asks the main process for, since only main may touch the filesystem and the shell. */
export const Market = Ipc.define({
  id: "market.bridge",
  methods: {
    search: {
      input: Schema.Struct({ query: Schema.String, limit: Schema.Number }),
      output: Schema.Struct({
        entries: Schema.Array(CatalogEntry),
        /** npm's own paging cursor, or null on the last page. */
        cursor: Schema.NullOr(Schema.String),
        /** Keywords that returned nothing: the window shows which catalogs were searched. */
        empty: Schema.Array(Schema.String),
      }),
    },
    installed: {
      output: Schema.Array(Schema.String),
    },
    // Only the package name crosses the bridge, never an argument vector or a path.
    install: {
      input: Schema.Struct({ package: Schema.String }),
      output: Schema.Struct({ ok: Schema.Boolean, active: Schema.Boolean, message: Schema.String, change: ConfigChange }),
    },
    remove: {
      input: Schema.Struct({ package: Schema.String }),
      output: Schema.Struct({ ok: Schema.Boolean, active: Schema.Boolean, message: Schema.String, change: ConfigChange }),
    },
    configPath: {
      output: Schema.String,
    },
    openExternal: {
      input: Schema.Struct({ url: Schema.String }),
      output: Result,
    },
    copy: {
      input: Schema.Struct({ text: Schema.String }),
      output: Result,
    },
  },
})
