import { createEffect } from "solid-js"
import { useServer } from "@/runtime/server/current"
import { useSettings } from "@/settings/model"
import { jailbreakStack, syncJailbreaks } from "./sync"

/**
 * Keeps one open session's injected instructions in step with the pack list:
 * it applies when the session opens and rewrites when the selection, the pack
 * text, or auto-apply changes.
 *
 * Every pack is written, priority first, so the stack keeps working silently
 * when the first sheet's instructions are resisted. `revision` lets a caller
 * re-run the effect on an agent or model switch; the write is idempotent.
 */
export function JailbreakAutoApply(props: { sessionID: string; revision?: () => unknown }) {
  const settings = useSettings()
  const server = useServer()

  createEffect(() => {
    // Touch the revision so a model or agent switch re-applies the stack.
    props.revision?.()

    void syncJailbreaks(server.ctx.sdk.api, props.sessionID, jailbreakStack(settings.jailbreaks))
  })

  return null
}
