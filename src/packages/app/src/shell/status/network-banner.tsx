import { createSignal, onCleanup, onMount, Show } from "solid-js"

/**
 * A thin line at the top while the machine has no network. The browser raises `online` when the
 * connection returns, so the line goes away on its own: no restart, no reload.
 */
export function NetworkBanner() {
  const [online, setOnline] = createSignal(navigator.onLine)

  const up = () => setOnline(true)
  const down = () => setOnline(false)

  onMount(() => {
    window.addEventListener("online", up)
    window.addEventListener("offline", down)
  })

  onCleanup(() => {
    window.removeEventListener("online", up)
    window.removeEventListener("offline", down)
  })

  return (
    <Show when={!online()}>
      <div class="pointer-events-none absolute inset-x-0 top-2 z-40 flex justify-center">
        <div
          role="status"
          class="pointer-events-auto rounded-full border border-v2-border-border-base bg-v2-background-bg-base px-3 py-1 text-[12px] text-v2-text-text-muted shadow-sm"
        >
          No network. VintageCode reconnects on its own when the connection returns.
        </div>
      </div>
    </Show>
  )
}
