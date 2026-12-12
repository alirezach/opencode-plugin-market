# opencode-market

A plugin **and skill** marketplace for OpenCode Desktop. Browse packages published on npm, compare their popularity,
install with one click, and get confirmation only once a plugin is actually active — without leaving the app.

**Repository:** https://github.com/alirezach/opencode-plugin-market

## What it does

### Plugins

- **Settings → Market → Plugins on npm** lists packages tagged `opencode-plugin` on npm, newest first, and searches
  them by name or keyword.
- **Install** asks for confirmation, runs `opencode plugin add <package>`, and adds the package to `plugins` in
  `~/.config/opencode/opencode.json(c)`. It then polls `opencode plugin list` until the package appears with a real id
  and version, so **Install reports success only when the plugin is actually active**. If a package was added to the
  config but OpenCode cannot load it (typically an OpenCode V1 plugin, which V2 rejects), the toast explains why.
- **Remove** reverses both steps. A package already in `plugins` shows an **In config** badge and offers **Remove**
  instead of **Install**.

### Skills

- The **Skills on npm** tab searches packages tagged `opencode-skill` / `opencode-skills`.
- **Install skill** downloads the npm package and copies its `SKILL.md` (plus supporting files) into
  `~/.config/opencode/skills/<id>/`, where OpenCode discovers it. Handles scoped packages and versions.

### Popularity and sorting

- Both catalogs show **★ GitHub stars** and **⬇ npm downloads (last month)** for every package.
- Sort by **Updated** (default), **Stars**, or **Downloads**; unknown values always sort last.
- Downloads come from npm's downloads API (batched for unscoped names, individual requests for scoped ones). Stars
  come from GitHub for the first 20 repositories and are cached for an hour. Set `GITHUB_TOKEN` in the app's
  environment for a higher GitHub rate limit.

### Access

The market is reachable from **Settings**, the command palette (**Open plugin market**), `/market`, and a side panel.
Install and remove run only in the desktop app: they need the network, the filesystem, and the `opencode` CLI, which
only the main process may touch. The CLI is resolved from `OPENCODE_CLI`, then `PATH`, then the CLI bundled with
OpenCode Desktop — no manual symlink is needed. In a browser tab the page says these actions are unavailable.

## Install

Install straight from GitHub (the built GUI bundle is committed):

```sh
opencode plugin add git+https://github.com/alirezach/opencode-plugin-market.git
```

Or load a local checkout by adding it to `~/.config/opencode/opencode.json(c)`:

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": ["/absolute/path/to/opencode-plugin-market"]
}
```

`npm run compile` generates `dist/gui-experimental.cjs`, the `./gui-experimental` entrypoint referenced by
`package.json`.

### Publishing to npm

The directory is a normal npm package, so npm can host an installable version alongside the GitHub source.

```sh
npm run compile
npm login
npm publish --access public
```

> The `name` in `package.json` is `opencode-market`, which is already taken on npm. Rename it to a scoped name such as
> `@alirezach/opencode-market` before publishing. `package.json` already points `repository`, `homepage`, and `bugs`
> at this GitHub repo.

## How it is put together

| File | Part | Runs in |
| --- | --- | --- |
| `src/index.ts` | Server part. Only sets the plugin id (`market`). | OpenCode server |
| `src/gui.tsx` | The `./gui-experimental` entry: declarations, window setup, main setup, styles. | Desktop |
| `src/gui/window.tsx` | Contributes the Settings page, the command, and the side panel. | Every window |
| `src/gui/Page.tsx` | The three tabs: plugins, skills, installed. | Every window |
| `src/gui/Marketplace.tsx`, `SkillCatalog.tsx`, `Installed.tsx` | Catalog and installed-package UI. | Every window |
| `src/gui/SortBar.tsx`, `stats.ts` | Shared sort control, count formatting, and sorting. | Every window |
| `src/contract.ts` | `Ipc` contract: the only way a window reaches the filesystem and the shell. | Both |
| `src/main/npm.ts` | npm search and popularity stats, config reading, JSONC parsing. | Main process |
| `src/main/manage.ts` | `opencode plugin add/remove`, CLI discovery, activation check, config edit. | Main process |
| `src/main/skills.ts` | Downloads a skill package and installs its `SKILL.md`. | Main process |

Only package names and http(s) URLs cross into the main process; it never runs a command built from arbitrary input.

## Develop

```sh
npm install
npm run watch       # rebuilds dist/gui-experimental.cjs on every change
npm run typecheck   # tsc --noEmit
npm run compile
```

A rebuild reloads the GUI in every window and in the main process; the server entry does not restart. If a rebuild
leaves the main process serving an old IPC contract (for example "no method searchSkills"), restart the OpenCode
Desktop app once.

## Notes

- The build script is deliberately named **`compile`**, not `build`. OpenCode's git-dependency installer runs pacote's
  prepare step for packages with a `build` / `prepare` / `prepack` script, and its compiled binary re-executes itself
  instead of npm — so `opencode plugin add git+...` fails with `git dep preparation failed`
  ([opencode#49704](https://github.com/anomalyco/opencode/issues/49704)). The built `dist/gui-experimental.cjs` is
  committed, so no install-time build is needed.
- `files` includes both `dist` and `src`: the `.` export is the TypeScript server entry (`src/index.ts`). A Git or npm
  install must ship it — the GUI entry alone is not enough, and OpenCode will list the plugin but not open its page.
- The GUI plugin API is experimental (`./gui-experimental`) and may change between OpenCode releases. This targets
  `@opencode/plugin` 2.3.
- The market writes the config as plain JSON: hand-written comments in `opencode.jsonc` are lost when it edits the
  file. Editing `plugins` by hand is always still fine — the market reads both `opencode.json` and `opencode.jsonc`.
- npm search and the downloads API are rate limited by npm, not the market. A failed search shows npm's error and a
  retry button.
