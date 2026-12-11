import type { Platform } from "@opencode/app/desktop"
import type { ElectronAPI } from "../api-types"
import { setPinchZoomEnabled, setZoomLevel, webviewZoom, zoomLevel } from "../window/zoom"
import { windowFullscreen } from "../window/fullscreen"
import { DragCancelEvent } from "../../shared/ipc-transport"
import { createPluginBridge } from "../plugins"
import { LICENSE_KID, LICENSE_URL, STORAGE } from "../license/config"
import { licenseStatus } from "../license/status"
import { createDesktopFiles } from "./files"
import { createDesktopMenuAction } from "./menu"
import { createDesktopNotify } from "./notifications"
import { createDesktopStorage } from "./storage"

export type DesktopWindowState = {
  id: string
  version: string
}

export function createDesktopPlatform(api: ElectronAPI, windowState: DesktopWindowState): Platform {
  const os = desktopOS()

  return {
    platform: "desktop",
    os,
    version: windowState.version,
    // The id of the key that signs the lease, printed in About so a report can name the key
    // build the user runs. It is public: the same id answers at `/health` on the key server.
    licenseKid: LICENSE_KID,
    // The About panel asks this when it opens. A timeout keeps a dead network from leaving the dot
    // spinning, and any failure answers false: a dot must never throw into the panel.
    licenseServerCheck: async () => {
      try {
        const response = await fetch(`${LICENSE_URL}/health`, {
          cache: "no-store",
          signal: AbortSignal.timeout(5_000),
        })

        // `/health` answers 200 with `ok: false` when the database is down, so the status alone
        // would paint a green dot over a server that cannot hand out a key.
        if (!response.ok) return false

        const body = (await response.json()) as { ok?: unknown }

        return body?.ok === true
      } catch {
        return false
      }
    },
    windowID: windowState.id,
    ...createDesktopFiles(api, os),
    ...createDesktopStorage(api),
    exportDebugLogs: () => api.exportDebugLogs(),
    readDebugLog: () => api.readDebugLog(),
    revealDebugLog: () => api.revealDebugLog(),
    sampleProjectPath: () => api.getSampleProjectPath(),
    resetOnboarding: () => api.resetOnboarding(),
    setForceFocus: (enabled) => api.setForceFocus(enabled),
    recordFatalRendererError: (error) => api.recordFatalRendererError(error),
    restart: async () => api.relaunch(),
    resetUsage: () => api.resetUsage(),
    resetRequested: api.getWindowBootstrap().resetRequested === true,
    licenseStatus: () => licenseStatus(),
    licenseDeviceId: () => localStorage.getItem(STORAGE.device) ?? undefined,
    getUsageResetReport: () => api.getUsageResetReport(),
    getUsageResetRoute: () => api.getUsageResetRoute(),
    getUsageResetProgress: () => api.getUsageResetProgress(),
    getUsageResetLog: () => api.getUsageResetLog(),
    clearUsageResetLog: () => api.clearUsageResetLog(),
    getUsageAutoReset: () => api.getUsageAutoReset(),
    setUsageAutoReset: (enabled) => api.setUsageAutoReset(enabled),
    getUsageAutoContinue: () => api.getUsageAutoContinue(),
    clearUsageAutoContinue: () => api.clearUsageAutoContinue(),
    onUsageResetStarted: (callback) => api.onUsageResetStarted(callback),
    notify: createDesktopNotify(api),
    fetch: (input, init) => {
      if (input instanceof Request) return fetch(input)

      return fetch(input, init)
    },
    webviewZoom,
    zoomLevel,
    setZoomLevel,
    windowFullscreen,
    requestMicrophone: () => api.requestMicrophone(),
    setVoiceCallActive: (active) => api.setVoiceCallActive(active),
    setTrafficLightsPosition: (position) => api.setTrafficLightsPosition(position),
    getPinchZoomEnabled: () => api.getPinchZoomEnabled(),
    setPinchZoomEnabled,
    getSpellcheckEnabled: () => api.getSpellcheckEnabled(),
    setSpellcheckEnabled: (enabled) => api.setSpellcheckEnabled(enabled),
    onDragCancel: (callback) => {
      window.addEventListener(DragCancelEvent, callback)

      return () => window.removeEventListener(DragCancelEvent, callback)
    },
    runDesktopMenuAction: createDesktopMenuAction(api),
    checkAppExists: async (appName) => {
      return api.checkAppExists(appName)
    },
    plugins: createPluginBridge(),
  }
}

function desktopOS() {
  if (navigator.userAgent.includes("Mac")) return "macos"

  if (navigator.userAgent.includes("Windows")) return "windows"

  if (navigator.userAgent.includes("Linux")) return "linux"

  return undefined
}
