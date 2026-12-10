import { resolveChannel } from "./utils"

const arg = process.argv[2]

const channel = arg === "dev" || arg === "beta" || arg === "prod" ? arg : resolveChannel()

const appId = channel === "prod" ? "ai.vintagecode.desktop" : `ai.vintagecode.desktop.${channel}`

const productName = channel === "prod" ? "VintageCode" : `VintageCode ${channel.charAt(0).toUpperCase() + channel.slice(1)}`

const summary = `Free, uncensored AI coding agent${channel !== "prod" ? ` (${channel})` : ""}`

const xml = `<?xml version="1.0" encoding="UTF-8"?>
<component type="desktop-application">
  <id>${appId}</id>

  <metadata_license>CC0-1.0</metadata_license>
  <project_license>MIT</project_license>

  <name>${productName}</name>
  <summary>${summary}</summary>

  <developer id="ai.vintagecode">
    <name>VintageCode</name>
  </developer>

  <description>
    <p>
      VintageCode is a free desktop coding agent with a bundled engine, any model provider,
      and a one-click usage reset.
    </p>
  </description>

  <launchable type="desktop-id">${appId}.desktop</launchable>

  <content_rating type="oars-1.1" />

  <url type="homepage">https://vintagecode.pages.dev</url>
</component>
`

await Bun.write(`resources/${appId}.metainfo.xml`, xml)

console.log(`Generated metainfo for ${channel} at resources/${appId}.metainfo.xml`)
