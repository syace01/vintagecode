import { app } from "electron"

type Channel = "local" | "dev" | "beta" | "prod"

const raw = import.meta.env.OPENCODE_CHANNEL

export const CHANNEL: Channel = raw === "local" || raw === "dev" || raw === "beta" || raw === "prod" ? raw : "dev"

export const VERSION = app.isPackaged ? app.getVersion() : (process.env.OPENCODE_VERSION ?? app.getVersion())

const appNames = {
  local: "VintageCode Dev",
  dev: "VintageCode Dev",
  beta: "VintageCode Beta",
  prod: "VintageCode",
} satisfies Record<Channel, string>

const appIDs = {
  local: "ai.vintagecode.desktop.dev",
  dev: "ai.vintagecode.desktop.dev",
  beta: "ai.vintagecode.desktop.beta",
  prod: "ai.vintagecode.desktop",
} satisfies Record<Channel, string>

// Local renderer/server mode keeps the dev application identity.
export const APP_NAME = app.isPackaged ? appNames[CHANNEL] : "VintageCode Dev"

export const APP_ID = app.isPackaged ? appIDs[CHANNEL] : "ai.vintagecode.desktop.dev"
