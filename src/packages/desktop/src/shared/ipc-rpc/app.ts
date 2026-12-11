import { Schema } from "effect"
import { Rpc, RpcGroup } from "effect/rpc"

const ServerReadyData = Schema.Struct({
  url: Schema.String,
})

export const AppAwaitInitialization = Rpc.make("AppAwaitInitialization", { success: ServerReadyData })

export const AppReconnectService = Rpc.make("AppReconnectService", { success: ServerReadyData })

// The renderer listens for DeepLinksOpened before it reports ready, and acknowledges each delivery once handled.
export const AppReadyDeepLinks = Rpc.make("AppReadyDeepLinks")

export const AppAcknowledgeDeepLinks = Rpc.make("AppAcknowledgeDeepLinks", {
  payload: { attempt: Schema.Number },
})

export const AppIsFirstLaunchOnboardingPending = Rpc.make("AppIsFirstLaunchOnboardingPending", {
  success: Schema.Boolean,
})

export const AppFinishFirstLaunchOnboarding = Rpc.make("AppFinishFirstLaunchOnboarding", {
  payload: { createDefaultProject: Schema.Boolean },
  success: Schema.NullOr(Schema.String),
})

export const AppCheckAppExists = Rpc.make("AppCheckAppExists", {
  payload: { appName: Schema.String },
  success: Schema.Boolean,
})

export const AppResolveAppPath = Rpc.make("AppResolveAppPath", {
  payload: { appName: Schema.String },
  success: Schema.NullOr(Schema.String),
})

export const AppSetBackgroundColor = Rpc.make("AppSetBackgroundColor", {
  payload: { color: Schema.String },
})

export const AppExportDebugLogs = Rpc.make("AppExportDebugLogs", { success: Schema.String })

export const AppReadDebugLog = Rpc.make("AppReadDebugLog", { success: Schema.String })

export const AppGetSampleProjectPath = Rpc.make("AppGetSampleProjectPath", { success: Schema.NullOr(Schema.String) })

export const AppResetOnboarding = Rpc.make("AppResetOnboarding")

export const AppRevealDebugLog = Rpc.make("AppRevealDebugLog")

export const AppSetForceFocus = Rpc.make("AppSetForceFocus", {
  payload: { enabled: Schema.Boolean },
})

export const AppRecordFatalRendererError = Rpc.make("AppRecordFatalRendererError", {
  payload: {
    error: Schema.Struct({
      error: Schema.String,
      url: Schema.String,
      version: Schema.optionalKey(Schema.String),
      platform: Schema.String,
      os: Schema.optionalKey(Schema.String),
    }),
  },
})

export const AppGetSpellcheckEnabled = Rpc.make("AppGetSpellcheckEnabled", { success: Schema.Boolean })

export const AppSetSpellcheckEnabled = Rpc.make("AppSetSpellcheckEnabled", {
  payload: { enabled: Schema.Boolean },
})

export const AppSetNativeTranslations = Rpc.make("AppSetNativeTranslations", {
  payload: { value: Schema.Unknown },
})

export const AppRelaunch = Rpc.make("AppRelaunch")

// A reset reports status and raw tool output only; every user-facing sentence is rendered from an i18n key.
export const AppResetUsage = Rpc.make("AppResetUsage", {
  success: Schema.Union([
    Schema.Struct({ status: Schema.Literal("missing") }),
    // Windows hands the work to its own console, which closes the app before touching the tunnel.
    Schema.Struct({ status: Schema.Literal("started") }),
    Schema.Struct({
      status: Schema.Literal("done"),
      ip: Schema.String,
      previous: Schema.optionalKey(Schema.String),
    }),
    Schema.Struct({
      status: Schema.Literal("failed"),
      reason: Schema.Literals(["managed", "command", "verify", "busy", "folder"]),
      detail: Schema.optionalKey(Schema.String),
    }),
  ]),
})

// The reset console runs while the app is closed, so it leaves its outcome on disk. Reading it
// consumes it: one reset shows one notice, on the boot that follows.
export const AppGetUsageResetReport = Rpc.make("AppGetUsageResetReport", {
  success: Schema.NullOr(
    Schema.Struct({
      ok: Schema.Boolean,
      ip: Schema.optionalKey(Schema.String),
      previous: Schema.optionalKey(Schema.String),
      via: Schema.optionalKey(Schema.String),
      at: Schema.optionalKey(Schema.Number),
      startedAt: Schema.optionalKey(Schema.Number),
      durationMs: Schema.optionalKey(Schema.Number),
      tries: Schema.optionalKey(Schema.Number),
      automatic: Schema.optionalKey(Schema.Boolean),
      interrupted: Schema.optionalKey(Schema.String),
    }),
  ),
})

// The route a reset saved, if any. The confirmation names it before the press, so the person knows
// which route the reset is about to replace.
export const AppGetUsageResetRoute = Rpc.make("AppGetUsageResetRoute", {
  success: Schema.NullOr(
    Schema.Struct({
      proxy: Schema.String,
      via: Schema.optionalKey(Schema.String),
      at: Schema.optionalKey(Schema.Number),
    }),
  ),
})

// While the console holds the app closed it writes its stage to disk. The renderer polls this and
// the last boot reads it to say where the run went, instead of only whether it worked.
export const AppGetUsageResetProgress = Rpc.make("AppGetUsageResetProgress", {
  success: Schema.NullOr(
    Schema.Struct({
      stage: Schema.String,
      at: Schema.optionalKey(Schema.Number),
      startedAt: Schema.optionalKey(Schema.Number),
      detail: Schema.optionalKey(Schema.String),
      pid: Schema.optionalKey(Schema.Number),
    }),
  ),
})

// The full run log, so a failure can be copied in one click instead of hunted in %APPDATA%.
export const AppGetUsageResetLog = Rpc.make("AppGetUsageResetLog", { success: Schema.String })

export const AppClearUsageResetLog = Rpc.make("AppClearUsageResetLog")

// A gate failure goes to the run's license.log with the code support asks for, so a report can be
// matched to a line instead of a screenshot.
export const AppLogGateError = Rpc.make("AppLogGateError", {
  payload: { code: Schema.String, message: Schema.String, at: Schema.Number },
})

// How long a gate took, and how it ended. A slow network then reads as a number in license.log
// instead of a support guess, and the outcome says whether the wait ended in a key, a refusal or
// the deadline.
export const AppLogGateTiming = Rpc.make("AppLogGateTiming", {
  payload: { seconds: Schema.Number, outcome: Schema.String, at: Schema.Number },
})

// The auto-reset toggle lives in the main process: it keeps watching the server log while the window is closed.
export const AppGetUsageAutoReset = Rpc.make("AppGetUsageAutoReset", { success: Schema.Boolean })

export const AppSetUsageAutoReset = Rpc.make("AppSetUsageAutoReset", {
  payload: { enabled: Schema.Boolean },
})

// Epoch ms of the last automatic reset that needs a failed prompt replayed (0 = none). Read twice
// without clearing means two boots replay once: the admission is idempotent on the original prompt ID.
export const AppGetUsageAutoContinue = Rpc.make("AppGetUsageAutoContinue", { success: Schema.Number })

export const AppClearUsageAutoContinue = Rpc.make("AppClearUsageAutoContinue")

export const AppRpcs = RpcGroup.make(
  AppAwaitInitialization,
  AppReconnectService,
  AppReadyDeepLinks,
  AppAcknowledgeDeepLinks,
  AppIsFirstLaunchOnboardingPending,
  AppFinishFirstLaunchOnboarding,
  AppCheckAppExists,
  AppResolveAppPath,
  AppSetBackgroundColor,
  AppExportDebugLogs,
  AppReadDebugLog,
  AppRevealDebugLog,
  AppGetSampleProjectPath,
  AppResetOnboarding,
  AppSetForceFocus,
  AppGetSpellcheckEnabled,
  AppSetSpellcheckEnabled,
  AppRecordFatalRendererError,
  AppSetNativeTranslations,
  AppRelaunch,
  AppResetUsage,
  AppGetUsageResetReport,
  AppGetUsageResetRoute,
  AppGetUsageResetProgress,
  AppGetUsageResetLog,
  AppClearUsageResetLog,
  AppGetUsageAutoReset,
  AppSetUsageAutoReset,
  AppGetUsageAutoContinue,
  AppClearUsageAutoContinue,
  AppLogGateError,
  AppLogGateTiming,
)
