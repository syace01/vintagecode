import { useDialog } from "@opencode/ui/context/dialog"
import { Icon } from "@opencode/ui/icon"
import { Loader } from "@opencode/ui/loader"
import { createEffect, createSignal, onCleanup, onMount, Show } from "solid-js"
import { useLanguage } from "@/runtime/i18n/language"
import { usePlatform } from "@/runtime/platform/platform"
import { UsageResetConfirmDialog, UsageResetDialog } from "./dialog"
import {
  IDLE_USAGE_RESET,
  isUsageResetBusy,
  isUsageResetConfirmOpen,
  isUsageResetDialogOpen,
  transitionUsageReset,
  usageResetLabelKey,
  type UsageResetEvent,
  type UsageResetState,
} from "./machine"

/**
 * The corner control: one press asks for confirmation, then the main process starts a reset. On
 * Windows the app closes and a console re-registers WARP or Tor, verifies free usage, and reopens
 * VintageCode; a missing client or a failure opens the dialog instead.
 */
export function UsageResetButton() {
  const platform = usePlatform()
  const language = useLanguage()
  const dialog = useDialog()
  const [machine, setMachine] = createSignal<UsageResetState>(IDLE_USAGE_RESET)

  const dispatch = (event: UsageResetEvent) => setMachine((state) => transitionUsageReset(state, event))

  // The console runs while the app is closed, so its outcome waits on disk. This mount is the boot
  // that follows: read the report once, before anything else can claim the dialog.
  onMount(async () => {
    const report = await platform.getUsageResetReport?.().catch(() => undefined)

    if (!report) return

    dispatch({ type: "reset.reported", outcome: report })
  })

  // The caller has already confirmed (or retried); the machine is `working` by the time this runs.
  const run = async () => {
    const reset = platform.resetUsage

    if (!reset) return

    const result = await reset().catch(() => undefined)

    if (!result) return dispatch({ type: "reset.failed", reason: "command" })

    if (result.status === "missing") return dispatch({ type: "reset.missing" })

    if (result.status === "failed")
      return dispatch({ type: "reset.failed", reason: result.reason, detail: result.detail })

    if (result.status === "started") return dispatch({ type: "reset.started" })

    dispatch({ type: "reset.done" })
  }

  const request = () => {
    if (isUsageResetBusy(machine())) return

    dispatch({ type: "reset.requested" })
  }

  // A retry from the failure dialog skips the confirmation: the person accepted the reset already.
  const retry = () => {
    dispatch({ type: "reset.confirmed" })
    void run()
  }

  createEffect(() => {
    if (!isUsageResetConfirmOpen(machine())) return

    void dialog.show(
      () => (
        <UsageResetConfirmDialog
          onConfirm={() => {
            dialog.close()
            dispatch({ type: "reset.confirmed" })
            void run()
          }}
        />
      ),
      () => dispatch({ type: "reset.cancelled" }),
    )
  })

  // Main pushes this for automatic resets while the user is mid-prompt, so the pill flips to
  // Restarting even though nobody touched the corner control; unlisten ties it to this mount.
  createEffect(() => {
    const started = platform.onUsageResetStarted

    if (!started) return

    onCleanup(
      started((data) => {
        if (!data.automatic && isUsageResetBusy(machine())) return

        dispatch({ type: "reset.started" })
      }),
    )
  })

  createEffect(() => {
    const state = machine()

    if (!isUsageResetDialogOpen(state)) return

    void dialog.show(
      () => <UsageResetDialog state={state} onRetry={retry} />,
      () => dispatch({ type: "dialog.dismissed" }),
    )
  })

  return (
    <Show when={platform.resetUsage}>
      <button
        type="button"
        data-component="usage-reset"
        aria-label={language.t("usageReset.tooltip")}
        title={language.t("usageReset.tooltip")}
        disabled={isUsageResetBusy(machine())}
        onClick={request}
        class="absolute start-[11px] bottom-[10px] z-30 flex h-7 items-center gap-1.5 rounded-full border border-v2-border-border-base bg-v2-background-bg-base px-2.5 text-[12px] leading-4 font-[440] tracking-[-0.04px] text-v2-text-text-faint shadow-sm transition-colors hover:bg-v2-background-bg-layer-02 hover:text-v2-text-text-muted focus-visible:bg-v2-background-bg-layer-02 focus-visible:outline-none disabled:pointer-events-none"
      >
        <Show
          when={!isUsageResetBusy(machine())}
          fallback={<Loader width={14} height={14} class="text-v2-text-text-faint" />}
        >
          <Icon name="refresh" size="small" />
        </Show>
        <span class="truncate">{language.t(usageResetLabelKey(machine()))}</span>
        <span aria-hidden="true" class="text-v2-text-text-faint/40">
          ·
        </span>
        <span class="truncate text-v2-text-text-faint/60">{language.t("usageReset.credit")}</span>
      </button>
    </Show>
  )
}
