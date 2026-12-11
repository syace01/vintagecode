import { Button } from "@opencode/ui/button"
import { useDialog } from "@opencode/ui/context/dialog"
import { Dialog, DialogBody, DialogFooter, DialogHeader, DialogTitleGroup } from "@opencode/ui/dialog"
import { createSignal, onMount, Show } from "solid-js"
import { usePlatform } from "@/runtime/platform/platform"
import { diagnosticsText, type DiagnosticsFacts } from "./diagnostics"

/**
 * The support page: the facts a helper needs, in plain lines, with a copy and a save button. It holds
 * nothing that could be a secret, so it can go into a public issue.
 */
export function DiagnosticsDialog() {
  const dialog = useDialog()
  const platform = usePlatform()
  const [text, setText] = createSignal("")
  const [saved, setSaved] = createSignal<"yes" | "no" | undefined>()

  onMount(async () => {
    const route = await platform.getUsageResetRoute?.().catch(() => undefined)
    const key = await platform.licenseStatus?.().catch(() => undefined)
    const facts: DiagnosticsFacts = {
      version: platform.version,
      os: platform.os,
      route: route?.proxy,
      deviceId: platform.licenseDeviceId?.(),
      key,
    }

    setText(diagnosticsText(facts))
  })

  const copy = async () => {
    await (platform.writeClipboardText?.(text()) ?? navigator.clipboard.writeText(text()))
    dialog.close()
  }

  const save = async () => {
    const ok = await platform.saveFile?.({ defaultPath: "vintagecode-diagnostics.txt" }, text()).catch(() => false)

    setSaved(ok ? "yes" : "no")
  }

  return (
    <Dialog fit containerClass="w-[min(calc(100vw-32px),520px)]!">
      <DialogHeader hideClose>
        <DialogTitleGroup title="Diagnostics" description="Nothing here is a key or a secret." />
      </DialogHeader>
      <DialogBody>
        <pre
          dir="ltr"
          class="m-0 max-h-64 overflow-auto break-all whitespace-pre-wrap rounded-md border border-v2-border-border-base bg-v2-background-bg-base p-2 font-mono text-[12px] leading-4 text-v2-text-text-muted"
        >
          {text()}
        </pre>
      </DialogBody>
      <DialogFooter>
        <Button variant="ghost" onClick={() => void copy()}>
          Copy
        </Button>
        <Show when={platform.saveFile}>
          <Button variant="ghost" onClick={() => void save()}>
            {saved() === "no" ? "Not saved" : saved() === "yes" ? "Saved" : "Save to file"}
          </Button>
        </Show>
        <Button variant="neutral" autofocus onClick={() => dialog.close()}>
          Close
        </Button>
      </DialogFooter>
    </Dialog>
  )
}
