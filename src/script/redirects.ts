/**
 * The `_redirects` file the feed host serves.
 *
 * electron-updater asks for `latest.yml`, then downloads the file it names — a bare
 * `vintagecode-desktop-win-x64.exe` on the feed host. That name is not the asset GitHub holds (the asset carries its
 * version), so a redirect bridges them. It was edited by hand and went stale: after a release it still named the previous
 * tag and an older asset name, so the app would have downloaded an older build than the feed advertised, or a 404.
 *
 * It is written with the feed instead, from the same version, so the two cannot disagree.
 */
export function redirectsFor(version: string, repo: string) {
  const asset = `vintagecode-desktop-win-x64-${version}.exe`
  const base = `https://github.com/${repo}/releases/download/v${version}`

  return [
    "# Written by src/script/push.ts with the feed. Edit the script, not this file.",
    "/latest.yml                               /latest.yml 200",
    `/vintagecode-desktop-win-x64.exe          ${base}/${asset} 302`,
    `/vintagecode-desktop-win-x64.exe.blockmap ${base}/${asset}.blockmap 302`,
    "/*                                        https://vintagecode.pages.dev/:splat 302",
    "",
  ].join("\n")
}
