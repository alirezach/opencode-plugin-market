# opencode-market

A plugin **and skill** marketplace for OpenCode Desktop. Browse packages published on npm, compare their popularity,
install with one click, and get confirmation only once a plugin is actually active — without leaving the app.

**Repository:** https://github.com/alirezach/opencode-plugin-market

> **Compatibility:** `v0.2.0` uses the new Psychoscript GUI (`gui/plugin.toml`) and requires **OpenCode 2.6+**.
> For OpenCode 2.5.x use `v0.1.1`, which used the legacy `.cjs` GUI bundle.

## What it does

- **Settings → Market** has three tabs:
  - **Plugins on npm** — packages tagged `opencode-plugin` / `opencode`.
  - **Skills on npm** — packages tagged `opencode-skill` / `opencode-skills`; Install copies `SKILL.md` into
    `~/.config/opencode/skills/<id>/`.
  - **In config** — package plugins already listed in `opencode.json(c)`, with Remove.
- Both catalogs show **★ GitHub stars** and **↓ npm downloads (last month)**, and sort by **Updated**, **Stars**, or
  **Downloads**. Unknown values sort last. Downloads come from npm's downloads API; stars from GitHub, cached for an
  hour. `GITHUB_TOKEN` in the app environment raises the GitHub rate limit.
- **Install** runs `opencode plugin add <package>`, adds it to `plugins`, then polls `opencode plugin list` until the
  package has a real id and version. Success means the plugin is actually active; a V1-only plugin that V2 rejects is
  reported with an explanation.
- The CLI is resolved from `OPENCODE_CLI`, then `PATH`, then the CLI bundled with OpenCode Desktop.
- Also available as **Open plugin market** in the command palette and `/market`.

All privileged work happens in the server part, which exposes a typed RPC (`market`). The desktop window calls it
through the `Server` service with the `server-write` capability.

## Install

```sh
opencode plugin add git+https://github.com/alirezach/opencode-plugin-market.git#v0.2.0
```

Or load a local checkout in `~/.config/opencode/opencode.json(c)`:

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": ["/absolute/path/to/opencode-plugin-market"]
}
```

The package is published-ready for npm as well:

```sh
npm login
npm publish --access public
```

> `opencode-market` is already taken on npm. Rename `name` to a scoped package such as `@alirezach/opencode-market`
> before publishing.

## How it is put together

| File | Part | Runs in |
| --- | --- | --- |
| `src/index.ts` | Server part (`id: market`) registering the RPC. | OpenCode server |
| `src/rpc.ts` | RPC contract: `search`, `searchSkills`, `installed`, `install`, `remove`, `installSkill`, `configPath`. | Both (definition) |
| `src/main/npm.ts` | npm search, popularity stats, config reading, JSONC parsing. | Server |
| `src/main/manage.ts` | CLI discovery, `opencode plugin add/remove`, activation check, config edit. | Server |
| `src/main/skills.ts` | Downloads a skill package and installs its `SKILL.md`. | Server |
| `gui/plugin.toml` | Psychoscript GUI manifest (contract 1.20, `server-write`). | Desktop |
| `gui/init.js` | Window half: settings page, command, catalog UI. CommonJS, no build step. | Desktop windows |
| `gui/locales/en.json` | Interface copy. | Desktop windows |

## Develop

```sh
npm install
npm run typecheck
```

There is **nothing to compile**: save a file in `gui/` and the plugin reloads in place when the app runs with
`--plugin-hot`. `opencode-desktop --plugin-index` prints the plugin's state and contributions.

## Notes

- The GUI API is experimental. This plugin targets GUI contract 1.20 with OpenCode 2.6+; the old `@opencode/plugin/gui`
  `.cjs` bundle is no longer supported.
- The market writes config as plain JSON: hand-written comments in `opencode.jsonc` are lost when it edits the file.
- npm's git-dependency preparation rejects packages with a `build` script in some OpenCode versions, so this package
  deliberately has no build script ([opencode#49704](https://github.com/anomalyco/opencode/issues/49704)). `src/` and
  `gui/` are shipped through `files` and loaded directly.
