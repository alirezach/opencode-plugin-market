# opencode-market

A plugin marketplace for OpenCode Desktop. Browse plugins published on npm, install and remove them, and see what is
already configured — without leaving the app.

## What it does

- **Settings → Market** lists packages tagged `opencode-plugin` on npm, newest first, and searches them by name or
  keyword. A second **Skills on npm** tab searches packages tagged `opencode-skill` / `opencode-skills` and installs
  their `SKILL.md` into `~/.config/opencode/skills`, where OpenCode discovers them.
- **Install** asks for confirmation, runs `opencode plugin add <package>`, and adds the package to `plugins` in
  `~/.config/opencode/opencode.json(c)`. It then polls `opencode plugin list` until the package appears with a real id
  and version, so **Install only reports success once the plugin is actually active**. If a package is added to the
  config but OpenCode cannot load it (typically an OpenCode V1 plugin, which V2 rejects), the toast explains why.
- Both catalogs show **npm downloads (last month)** and **GitHub stars** per package, and can be sorted by **Updated**,
  **Stars**, or **Downloads**. Downloads come from npm's downloads API in one batch; stars are fetched from GitHub for
  the first 20 repositories and cached for an hour. Set `GITHUB_TOKEN` for a higher GitHub rate limit.
- The CLI is resolved from `OPENCODE_CLI`, then `PATH`, then the CLI bundled with OpenCode Desktop. No manual symlink
  is needed.
- **Remove** reverses both steps.
- A package already in `plugins` shows an **In config** badge and offers **Remove** instead of **Install**.
- Also reachable with the command palette (**Open plugin market**) or `/market`, and as a side panel.

Install and remove only run on the desktop app: they need the network, the filesystem and the `opencode` CLI, which
only the main process may touch. In a browser tab the page says so.

## How it is put together

| File | Part | Runs in |
| --- | --- | --- |
| `src/index.ts` | Server part. Only sets the plugin id (`market`). | OpenCode server |
| `src/gui.tsx` | The `./gui-experimental` entry: declarations, window setup, main setup, styles. | Desktop |
| `src/gui/window.tsx` | Contributes the Settings page, the command, and the side panel. | Every window |
| `src/gui/Page.tsx`, `Marketplace.tsx`, `Installed.tsx` | The UI. | Every window |
| `src/contract.ts` | `Ipc` contract: the only way a window reaches the filesystem and the shell. | Both |
| `src/main/npm.ts` | npm search, config reading, JSONC parsing. | Main process |
| `src/main/manage.ts` | `opencode plugin add/remove` plus the config edit. | Main process |

Only package names and http(s) URLs cross into the main process; it never runs a command built from arbitrary input.

## Develop

```sh
npm install
npm run watch        # rebuilds dist/gui-experimental.cjs on every change
```

Then load the directory as a local plugin. Its `package.json` has a `name` and `exports`, so OpenCode resolves the
`./gui-experimental` entry through them:

```jsonc
// ~/.config/opencode/opencode.jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": ["/absolute/path/to/opencode-plugin-market"]
}
```

A rebuild reloads the GUI in every window (not the server part); `opencode service restart` restarts everything.

`npm run typecheck` runs `tsc --noEmit`.

## Install from source

```sh
npm run build
opencode plugin add /absolute/path/to/opencode-plugin-market
```

## Share on GitHub

The directory is a normal npm package, so GitHub can host the source and npm can host the installable package.

```sh
# 1. Make the folder a repository
cd /path/to/opencode-plugin-market
git init
git add .
git commit -m "Initial commit"

# 2. Create the repo on GitHub, then push (set your own owner/name)
gh repo create <your-user>/opencode-plugin-market --public --source=. --remote=origin --push
# or: git remote add origin git@github.com:<your-user>/opencode-plugin-market.git && git push -u origin main

# 3. Build the GUI bundle before publishing
npm run build

# 4. Publish the package to npm (first time: npm login)
npm publish --access public
```

> The current `name` in `package.json` is `opencode-market`, which is already taken on npm. Rename it to a scoped
> name such as `@<your-user>/opencode-market` (or any free name) before `npm publish`.

Add these to `package.json` so npm links back to the repository:

```jsonc
"repository": { "type": "git", "url": "git+https://github.com/<your-user>/opencode-plugin-market.git" },
"homepage": "https://github.com/<your-user>/opencode-plugin-market#readme",
"bugs": { "url": "https://github.com/<your-user>/opencode-plugin-market/issues" }
```

Others can then install it from the Market, or with:

```sh
opencode plugin add <your-npm-name>
```

`dist/` must be committed if you want people to install straight from the Git URL
(`opencode plugin add git+https://github.com/<your-user>/opencode-plugin-market.git`); the GUI entry in
`package.json` points at `dist/gui-experimental.cjs`, which `npm run build` generates.

## Notes

- The GUI plugin API is experimental (`./gui-experimental`) and may change between OpenCode releases. This targets
  `@opencode/plugin` 2.3.
- The market writes the config as plain JSON: hand-written comments in `opencode.jsonc` are lost when it edits the file.
  Editing `plugins` by hand is always still fine — the market reads both `opencode.json` and `opencode.jsonc`.
- npm search is rate limited by npm, not the market. A failed search shows npm's error and a retry button.
