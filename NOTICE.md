# Third-party notices

What this app is built on, and under which terms. The full text of each licence lives in the package inside
`src/node_modules` after an install; this page is the list, so a person can see what they are running without opening a
folder.

## The engine

**opencode** — MIT. The coding agent the window starts, and the CLI in `src/packages/cli`. The project's site says the
engine is open source; this project packages it and adds the shell, the installer, the updater and the key server.

## The shell

**Electron 44.9.1** — MIT. It bundles:

- **Chromium** — BSD 3-clause, plus its own component list (ffmpeg, ICU, and others) inside the Electron package;
- **Node.js** — MIT.

Two files of Chromium are patched by Electron; the patch list is in the Electron package.

## Libraries

The app's own dependencies are listed in `src/packages/desktop/package.json` and `src/package.json`, with their versions in
`src/bun.lock`. Each keeps its own licence. Nothing in the package or the installer is relicensed by this project.

## Services, not code

- **Work.ink** — the gate page. It is a service this project sends a browser to; no code of theirs is bundled.
- **Cloudflare Workers and D1** — where the key server runs. No code is bundled.
- **GitHub Releases** — where the installer and the feed are published.

## This project's own terms

Not settled yet: there is no `LICENSE` file in this tree. The engine is MIT and this project's own layer is described as
"ours" in the README, but a licence file is the owner's decision and has not been made.

## Typefaces and pictures

The app and the site use the system font stack — no font file is bundled or downloaded. The icon set in
`src/packages/desktop/resources/icons` is this project's own.
