import { Button } from "@opencode/ui/button"
import { useDialog } from "@opencode/ui/context/dialog"
import { Dialog, DialogBody, DialogFooter, DialogHeader, DialogTitleGroup } from "@opencode/ui/dialog"
import { createSignal, onMount, Show } from "solid-js"
import { usePlatform } from "@/runtime/platform/platform"
import { redactSecrets } from "@/runtime/redact"
import { MAX_LOG_VIEW_LINES, tailLines } from "./tail"

/**
 * The log in plain text, newest last, cut to the last 500 lines. It reads the same file the export
 * button copies, and the folder button opens that file in the system file manager.
 */
export function LogDialog() {
  const dialog = useDialog()
  const platform = usePlatform()
  const [text, setText] = createSignal("")
  const [state, setState] = createSignal<"loading" | "ready" | "failed">("loading")

  const load = async () => {
    setState("loading")
    const raw = await platform
      .readDebugLog?.()
      .then((value) => value ?? "")
      .catch(() => undefined)

    if (raw === undefined) {
      setState("failed")

      return
    }

    // The log can hold a key or a token by accident; the view must not be the place it is shown or copied.
    setText(redactSecrets(tailLines(raw)))
    setState("ready")
  }

  onMount(() => void load())

  const copy = async () => {
    await (platform.writeClipboardText?.(text()) ?? navigator.clipboard.writeText(text()))
    dialog.close()
  }

  return (
    <Dialog fit containerClass="w-[min(calc(100vw-32px),760px)]!">
      <DialogHeader hideClose>
        <DialogTitleGroup
          title="Log"
          description={`The last ${MAX_LOG_VIEW_LINES} lines of this run, newest last.`}
        />
      </DialogHeader>
      <DialogBody>
        <pre
          dir="ltr"
          class="m-0 max-h-[60vh] min-h-40 overflow-auto rounded-md border border-v2-border-border-base bg-v2-background-bg-base p-2 font-mono text-[12px] leading-4 whitespace-pre text-v2-text-text-muted"
        >
          {state() === "loading" ? "Reading the log…" : state() === "failed" ? "The log cannot be read." : text()}
        </pre>
      </DialogBody>
      <DialogFooter>
        <Button variant="ghost" onClick={() => void load()}>
          Refresh
        </Button>
        <Button variant="ghost" onClick={() => void copy()}>
          Copy
        </Button>
        <Show when={platform.revealDebugLog}>
          <Button variant="ghost" onClick={() => void platform.revealDebugLog?.().catch(() => undefined)}>
            Open log folder
          </Button>
        </Show>
        <Button variant="neutral" autofocus onClick={() => dialog.close()}>
          Close
        </Button>
      </DialogFooter>
    </Dialog>
  )
}
