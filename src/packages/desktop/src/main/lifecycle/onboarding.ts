import { app } from "electron"
import { Effect, FileSystem, Option, Path } from "effect"
import { scoped } from "../native/logging"
import { hasExistingAppState } from "../storage/install-state"
import { FIRST_LAUNCH_ONBOARDING_COMPLETE_KEY } from "../storage/keys"
import { getStore } from "../storage/store"
import { nativeT } from "../native/translations"
import { sampleDirectory, writeSample } from "./sample"

export const initializeFirstLaunchOnboarding = Effect.fn("Onboarding.initialize")(function* (userDataPath: string) {
  const store = getStore()
  const current = store.get(FIRST_LAUNCH_ONBOARDING_COMPLETE_KEY)

  if (typeof current === "boolean") return current

  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const names = (yield* fs.exists(userDataPath)) ? yield* fs.readDirectory(userDataPath) : []

  const entries = yield* Effect.forEach(
    names,
    Effect.fnUntraced(function* (name) {
      const info = yield* fs.stat(path.join(userDataPath, name)).pipe(Effect.option)

      return { name, directory: Option.isSome(info) && info.value.type === "Directory" }
    }),
    { concurrency: "unbounded" },
  )

  const complete = hasExistingAppState(entries)
  store.set(FIRST_LAUNCH_ONBOARDING_COMPLETE_KEY, complete)

  return complete
})

export const isFirstLaunchOnboardingPending = Effect.fn("Onboarding.isPending")(function* () {
  const pending = getStore().get(FIRST_LAUNCH_ONBOARDING_COMPLETE_KEY) !== true
  yield* scoped("onboarding", Effect.logInfo("first launch onboarding pending checked", { pending }))

  return pending
})

/** Puts the first-run flag back, so the next start runs the first-run screens again. A test tool. */
export const resetFirstLaunchOnboarding = Effect.fn("Onboarding.reset")(function* () {
  getStore().set(FIRST_LAUNCH_ONBOARDING_COMPLETE_KEY, false)
  yield* scoped("onboarding", Effect.logInfo("first launch onboarding reset"))
})

/** The sample folder a first run leaves behind, or `null` when it is not there any more. */
export const sampleProjectPath = Effect.fn("Onboarding.samplePath")(function* () {
  const fs = yield* FileSystem.FileSystem
  const target = sampleDirectory(app.getPath("userData"), nativeT("desktop.onboarding.defaultProject"))

  return (yield* fs.exists(target)) ? target : null
})

export const finishFirstLaunchOnboarding = Effect.fn("Onboarding.finish")(function* (createDefaultProject: boolean) {
  if (!(yield* isFirstLaunchOnboardingPending())) {
    yield* scoped("onboarding", Effect.logInfo("first launch onboarding already completed"))

    return null
  }

  const fs = yield* FileSystem.FileSystem

  // Under the app's own data folder: a first run must not put a folder where the person keeps their work.
  const defaultProject = createDefaultProject
    ? sampleDirectory(app.getPath("userData"), nativeT("desktop.onboarding.defaultProject"))
    : null

  if (defaultProject) {
    yield* fs.makeDirectory(defaultProject, { recursive: true })
    // A sample a person can run at once. A folder that cannot take the files is still the project;
    // onboarding must not fail over a README.
    const written = yield* Effect.sync(() => writeSample(defaultProject)).pipe(Effect.catch(() => Effect.succeed([])))

    yield* scoped("onboarding", Effect.logInfo("sample project written", { files: written }))
  }

  getStore().set(FIRST_LAUNCH_ONBOARDING_COMPLETE_KEY, true)
  yield* scoped(
    "onboarding",
    Effect.logInfo("first launch onboarding completed", { createDefaultProject, defaultProject }),
  )

  return defaultProject
})
