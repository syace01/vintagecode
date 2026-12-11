import { createSignal, onCleanup, onMount, Show } from "solid-js"
import { usePlatform } from "@/runtime/platform/platform"
import { keyLabel } from "./label"

// A quiet corner line: how long the key lasts and whether the machine has a network. It names nothing
// that could identify the person, and it never shows the key itself.
export function StatusBar() {
  const platform = usePlatform()
  const [key, setKey] = createSignal<{ hours: number; minutes: number; expired: boolean } | undefined>()
  const [online, setOnline] = createSignal(typeof navigator === "undefined" ? true : navigator.onLine)

  onMount(() => {
    const read = async () => {
      const value = await platform.licenseStatus?.().catch(() => undefined)

      setKey(value)
    }

    void read()

    const timer = setInterval(() => void read(), 60_000)
    const up = () => setOnline(true)
    const down = () => setOnline(false)

    window.addEventListener("online", up)
    window.addEventListener("offline", down)

    onCleanup(() => {
      clearInterval(timer)
      window.removeEventListener("online", up)
      window.removeEventListener("offline", down)
    })
  })

  return (
    <Show when={platform.licenseStatus}>
      <div
        data-component="status-bar"
        class="pointer-events-none absolute end-[11px] bottom-[10px] z-30 flex h-7 items-center gap-2 rounded-full border border-v2-border-border-base bg-v2-background-bg-base px-2.5 text-[12px] leading-4 font-[440] tracking-[-0.04px] text-v2-text-text-faint shadow-sm"
      >
        <span class="truncate">{keyLabel(key())}</span>
        <span aria-hidden="true" class="text-v2-text-text-faint/40">
          ·
        </span>
        <span class="truncate text-v2-text-text-faint/60">{online() ? "online" : "offline"}</span>
      </div>
    </Show>
  )
}
