import { app, BrowserWindow } from "electron"
import { parseDesktopNativeBundle } from "@opencode/app/i18n/desktop-native"
import { Effect } from "effect"
import { AppRpcs } from "../../shared/ipc-rpc"
import { checkAppExists, resolveAppPath } from "../files/apps"
import { setForceFocus } from "../native/debug"
import { DesktopLogging, scoped } from "../native/logging"
import { getSpellcheckEnabled, setSpellcheckEnabled } from "../native/spellcheck"
import { setNativeTranslations } from "../native/translations"
import { IpcPortHandoff } from "../ipc-transport"
import { ApplicationLifecycle } from "../lifecycle"
import {
  finishFirstLaunchOnboarding,
  isFirstLaunchOnboardingPending,
  resetFirstLaunchOnboarding,
  sampleProjectPath,
} from "../lifecycle/onboarding"
import { BackgroundService } from "../service/background-service"
import { SidecarCredentials } from "../service/sidecar-credentials"
import { UsageAutoReset } from "../usage-reset/auto-reset"
import { UsageReset } from "../usage-reset"
import { UsageState } from "../usage-reset/state"
import { getWindowID, setBackgroundColor } from "../windows"
import { sender } from "./context"

export const appHandlers = AppRpcs.toLayer(
  Effect.gen(function* () {
    const handoff = yield* IpcPortHandoff
    const lifecycle = yield* ApplicationLifecycle.Service
    const background = yield* BackgroundService.Service
    const logging = yield* DesktopLogging.Service

    return AppRpcs.of({
      AppAwaitInitialization: () => background.connection.pipe(Effect.map(SidecarCredentials.ready)),
      AppReconnectService: () => background.reconnect.pipe(Effect.map(SidecarCredentials.ready)),
      AppReadyDeepLinks: (_request, context) =>
        Effect.sync(() => {
          const contents = sender(handoff, context)
          const win = BrowserWindow.fromWebContents(contents)
          // Only an app window's own renderer receives deep links, not one embedded in it.
          const id = win?.webContents === contents ? getWindowID(win) : undefined

          if (id) lifecycle.deepLinks.ready(id, context.client.id)
        }),
      AppAcknowledgeDeepLinks: ({ attempt }, context) =>
        Effect.sync(() => lifecycle.deepLinks.acknowledge(context.client.id, attempt)),
      AppIsFirstLaunchOnboardingPending: isFirstLaunchOnboardingPending,
      AppFinishFirstLaunchOnboarding: ({ createDefaultProject }) =>
        finishFirstLaunchOnboarding(createDefaultProject).pipe(Effect.orDie),
      AppCheckAppExists: ({ appName }) => checkAppExists(appName).pipe(Effect.orDie),
      AppResolveAppPath: ({ appName }) => resolveAppPath(appName).pipe(Effect.orDie),
      AppSetBackgroundColor: ({ color }) => Effect.sync(() => setBackgroundColor(color)),
      AppGetSpellcheckEnabled: () => Effect.sync(getSpellcheckEnabled),
      AppSetSpellcheckEnabled: ({ enabled }) => Effect.sync(() => setSpellcheckEnabled(enabled)),
      AppExportDebugLogs: () => logging.exportDebug,
      AppReadDebugLog: () => logging.readLog.pipe(Effect.orDie),
      AppRevealDebugLog: () => logging.revealLog,
      AppGetSampleProjectPath: () => sampleProjectPath().pipe(Effect.orDie),
      AppResetOnboarding: () => resetFirstLaunchOnboarding(),
      AppSetForceFocus: ({ enabled }, context) => promise(() => setForceFocus(sender(handoff, context), enabled)),
      AppRecordFatalRendererError: ({ error }) =>
        scoped("renderer", Effect.logError("fatal renderer error", { ...error })),
      AppSetNativeTranslations: ({ value }, context) =>
        Effect.sync(() => {
          const contents = sender(handoff, context)
          const win = BrowserWindow.fromWebContents(contents)

          if (!win || win.isDestroyed() || win.webContents !== contents) {
            throw new Error("Invalid native translation sender")
          }

          const bundle = parseDesktopNativeBundle(value)

          if (!bundle) throw new Error("Invalid native translation bundle")

          // An installed menu rebuilds through the translation listener in `ipc.ts`.
          setNativeTranslations(bundle)
        }),
      AppRelaunch: () => Effect.sync(lifecycle.relaunch),
      AppGetUsageAutoReset: () => Effect.sync(() => UsageAutoReset.enabled()),
      AppSetUsageAutoReset: ({ enabled }) => Effect.sync(() => UsageAutoReset.setEnabled(enabled)),
      AppGetUsageAutoContinue: () => Effect.sync(() => UsageAutoReset.autoContinueAt()),
      AppClearUsageAutoContinue: () => Effect.sync(() => UsageAutoReset.clearAutoContinue()),
      AppResetUsage: () =>
        promise(() => UsageReset.resetUsage()).pipe(
          Effect.tap((result) =>
            Effect.sync(() => {
              // Let the reply land so the renderer can say it is restarting before the window goes away.
              if (result.status === "started") setTimeout(() => app.quit(), 900)

              if (result.status === "done") {
                // macOS and Linux rotate in place; the relaunched app gets the same notice Windows
                // gets from its console script.
                UsageState.writeReport({
                  ok: true,
                  ip: result.ip,
                  previous: result.previous,
                  via: "warp",
                  durationMs: result.durationMs,
                })
                setTimeout(lifecycle.relaunch, 1_200)
              }
            }),
          ),
        ),
      AppGetUsageResetReport: () =>
        Effect.sync(() => UsageState.takeReport()).pipe(
          // One line per reset in the run's own log, so a slow or failed reset leaves a trace. The
          // addresses stay out of it on purpose: they are the person's, not ours.
          Effect.tap((report) =>
            report
              ? scoped(
                  "usage-reset",
                  Effect.logInfo("reset finished", {
                    version: app.getVersion(),
                    count: UsageState.runCount(),
                    ok: report.ok,
                    via: report.via ?? "direct",
                    tries: report.tries,
                    durationMs: report.durationMs,
                    interrupted: report.interrupted,
                  }),
                )
              : Effect.void,
          ),
        ),
      AppGetUsageResetRoute: () => Effect.sync(() => UsageState.savedRoute()),
      AppGetUsageResetProgress: () => Effect.sync(() => UsageState.readProgress()),
      AppGetUsageResetLog: () => Effect.sync(() => UsageState.readLog()),
      AppClearUsageResetLog: () => Effect.sync(() => UsageState.clearLog()),
      AppLogGateError: ({ code, message, at }) =>
        scoped("license", Effect.logError("gate error", { code, message, at: new Date(at).toISOString() })),
      AppLogGateTiming: ({ seconds, outcome, at }) =>
        scoped("license", Effect.logInfo("gate timing", { seconds, outcome, at: new Date(at).toISOString() })),
    })
  }),
)

function promise<A>(evaluate: () => A | Promise<A>) {
  return Effect.tryPromise(async () => evaluate()).pipe(Effect.orDie)
}
