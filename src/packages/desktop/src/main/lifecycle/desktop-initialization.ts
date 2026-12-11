export * as DesktopInitialization from "./desktop-initialization"

import { app } from "electron"
import { Context, Effect, Layer, Schedule } from "effect"
import { DesktopLogging, scoped } from "../native/logging"
import { INITIAL_MEMORY_STATE, memoryNotice, workingSetBytes } from "../native/memory"
import { healthLines } from "./health"
import { marks } from "./marks"
import {
  loadProxyEnvironment,
  preferApplicationEnvironment,
  prepareApplicationEnvironment,
  prepareDesktop,
} from "./environment"

export interface Interface {
  readonly version: string
}

export class Service extends Context.Service<Service, Interface>()("opencode/desktop/DesktopInitialization") {}

export const layer = Layer.effect(
  Service,
  Effect.gen(function* () {
    const logging = yield* DesktopLogging.Service
    yield* preferApplicationEnvironment
    // System certificates, the proxy and the net log serve later network work; the first window and
    // its IPC port do not wait for them.
    yield* Effect.forkScoped(
      prepareApplicationEnvironment.pipe(Effect.andThen(loadProxyEnvironment), Effect.andThen(logging.startNetwork)),
    )
    yield* Effect.promise(() => app.whenReady())
    yield* prepareDesktop
    marks.init = Date.now()

    // Four lines before the first window: what build, what machine, and where the app keeps its files.
    for (const line of healthLines({
      version: app.getVersion(),
      packaged: app.isPackaged,
      platform: process.platform,
      arch: process.arch,
      userData: app.getPath("userData"),
      logs: app.getPath("logs"),
    })) {
      yield* Effect.logInfo(line)
    }

    // A long session can hold memory it never gave back. The sum is checked every half minute; the log names
    // it once above 2 GB, so a slow app has a cause in writing before anyone reports one.
    yield* Effect.forkScoped(
      Effect.gen(function* () {
        let state = INITIAL_MEMORY_STATE

        yield* Effect.gen(function* () {
          const bytes = workingSetBytes(app.getAppMetrics())
          const next = memoryNotice(state, bytes)
          state = next.state

          if (next.warn) yield* scoped("memory", Effect.logWarning("app memory above 2 GB", { bytes }))
        }).pipe(Effect.repeat(Schedule.spaced(30_000)))
      }),
    )

    return Service.of({
      version: app.getVersion(),
    })
  }),
)
