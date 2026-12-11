import { useDialog } from "@opencode/ui/context/dialog"
import { Icon } from "@opencode/ui/icon"
import { Loader } from "@opencode/ui/loader"
import { createEffect, createSignal, onCleanup, onMount, Show } from "solid-js"
import { useLanguage } from "@/runtime/i18n/language"
import { usePlatform } from "@/runtime/platform/platform"
import { useCommand } from "@/shell/commands/command"
import { UsageResetConfirmDialog, UsageResetDialog } from "./dialog"
import { onUsageResetRequest } from "./request"
import {
  IDLE_USAGE_RESET,
  isUsageResetBusy,
  isUsageResetConfirmOpen,
  isUsageResetDialogOpen,
  lastReset,
  resetShortcut,
  resetTimeText,
  saveLastReset,
  USAGE_RESET_COMMAND,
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
  const command = useCommand()
  const dialog = useDialog()
  const [machine, setMachine] = createSignal<UsageResetState>(IDLE_USAGE_RESET)
  const [last, setLast] = createSignal(lastReset())

  const dispatch = (event: UsageResetEvent) => setMachine((state) => transitionUsageReset(state, event))

  const markLast = (at: number) => {
    saveLastReset(at)
    setLast(at)
  }

  // The shortcut only opens the confirmation, so a stray key press costs one dialog close and never a
  // reset. It is not in the command palette yet, so Settings > Shortcuts does not list it.
  onMount(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!resetShortcut(event)) return
      if (isUsageResetBusy(machine())) return

      event.preventDefault()
      request()
    }

    document.addEventListener("keydown", onKey)
    onCleanup(() => document.removeEventListener("keydown", onKey))

    // A support start with `--reset` lands on the same confirmation as the button. It asks once per
    // boot, and a cancelled confirmation leaves the app as it was.
    if (platform.resetRequested) request()
  })

  // The console runs while the app is closed, so its outcome waits on disk. This mount is the boot
  // that follows: read the report once, before anything else can claim the dialog.
  onMount(async () => {
    const report = await platform.getUsageResetReport?.().catch(() => undefined)

    if (!report) return

    // The report carries the moment the console wrote it, which is the reset itself. It is the only
    // place the exact finish time exists, so the button keeps it before the report is gone.
    if (report.at) markLast(report.at)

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

    if (result.status === "started") return finish("reset.started")

    finish("reset.done")
  }

  const finish = (type: "reset.started" | "reset.done") => {
    markLast(Date.now())
    dispatch({ type })
  }

  const request = () => {
    if (isUsageResetBusy(machine())) return

    dispatch({ type: "reset.requested" })
  }

  // The Help menu item and the palette entry both land here, and each one asks before anything runs.
  command.register("usage-reset", () => [
    {
      ...USAGE_RESET_COMMAND,
      title: language.t("usageReset.button"),
      category: language.t("command.category.settings"),
      onSelect: () => request(),
    },
  ])

  onCleanup(onUsageResetRequest(request))

  // A reset closes the window, so a confirmed press waits five seconds behind an Undo link. Nothing
  // has happened yet, so an undo costs nothing.
  const UNDO_MS = 5_000
  let timer: ReturnType<typeof setTimeout> | undefined

  const clearTimer = () => {
    if (timer === undefined) return

    clearTimeout(timer)
    timer = undefined
  }

  onCleanup(clearTimer)

  const start = () => {
    clearTimer()
    dispatch({ type: "reset.confirmed" })
    timer = setTimeout(() => {
      timer = undefined
      void run()
    }, UNDO_MS)
  }

  const undo = () => {
    clearTimer()
    dispatch({ type: "reset.undone" })
  }

  // A retry from the failure dialog skips the confirmation and the undo window: the person accepted
  // the reset already.
  const retry = () => {
    clearTimer()
    dispatch({ type: "reset.confirmed" })
    void run()
  }

  // Anything that leaves the undo window closes it: a reset main pushed, a failure, or a restart.
  createEffect(() => {
    if (machine().status === "armed") return

    clearTimer()
  })

  createEffect(() => {
    if (!isUsageResetConfirmOpen(machine())) return

    void dialog.show(
      () => (
        <UsageResetConfirmDialog
          last={last()}
          onConfirm={() => {
            dialog.close()
            start()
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

        markLast(Date.now())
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

  const shortcutHint = () => (platform.os === "macos" ? "\u2318\u2325R" : "Ctrl+Alt+R")

  const lastText = () => {
    const at = last()

    if (!at) return undefined

    const time = resetTimeText(at)

    if (!time) return undefined

    return language.t("usageReset.lastReset", { time })
  }

  return (
    <Show when={platform.resetUsage}>
      <Show when={machine().status === "armed"} fallback={<Pill />}>
        <div data-component="usage-reset" class={PILL} role="status">
          <Loader width={14} height={14} class="text-v2-text-text-faint" />
          <span class="truncate">{language.t("usageReset.armed")}</span>
          <button
            type="button"
            onClick={undo}
            class="rounded-sm px-0.5 text-v2-text-text-muted underline underline-offset-2 hover:text-v2-text-text-base focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-v2-border-border-base"
          >
            {language.t("usageReset.undo")}
          </button>
        </div>
      </Show>
    </Show>
  )

  // The idle, working and restarting faces are one button; only the armed face needs a second target.
  function Pill() {
    return (
      <button
        type="button"
        data-component="usage-reset"
        aria-label={language.t("usageReset.tooltip")}
        title={[language.t("usageReset.tooltip"), shortcutHint(), lastText()].filter(Boolean).join(" · ")}
        disabled={isUsageResetBusy(machine())}
        onClick={request}
        class={`${PILL} hover:bg-v2-background-bg-layer-02 hover:text-v2-text-text-muted focus-visible:bg-v2-background-bg-layer-02 focus-visible:outline-none disabled:pointer-events-none`}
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
    )
  }
}

const PILL =
  "absolute start-[11px] bottom-[10px] z-30 flex h-7 items-center gap-1.5 rounded-full border border-v2-border-border-base bg-v2-background-bg-base px-2.5 text-[12px] leading-4 font-[440] tracking-[-0.04px] text-v2-text-text-faint shadow-sm transition-colors"
