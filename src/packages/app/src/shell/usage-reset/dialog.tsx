import { Button } from "@opencode/ui/button"
import { useDialog } from "@opencode/ui/context/dialog"
import { Dialog, DialogBody, DialogFooter, DialogHeader, DialogTitleGroup } from "@opencode/ui/dialog"
import { Icon } from "@opencode/ui/icon"
import { createSignal, onMount, Show, type JSX } from "solid-js"
import { useLanguage } from "@/runtime/i18n/language"
import { usePlatform } from "@/runtime/platform/platform"
import { resetTimeText, type UsageResetFailure, type UsageResetState } from "./machine"

type OpenState = Extract<UsageResetState, { status: "missing" | "failed" | "reported" }>

/**
 * A reset closes the app and moves the network route, so the corner control asks before it starts.
 * The confirmation carries the same facts the console prints, in the place the person is looking.
 */
export function UsageResetConfirmDialog(props: { last?: number; onConfirm: () => void }) {
  const dialog = useDialog()
  const language = useLanguage()
  const platform = usePlatform()
  const [route, setRoute] = createSignal<string | undefined>()

  // The saved route is what this reset replaces, so it is named before the press, not after.
  onMount(async () => {
    const saved = await platform.getUsageResetRoute?.().catch(() => undefined)

    setRoute(saved?.proxy)
  })

  const routeText = () =>
    route()
      ? language.t("usageReset.confirm.route", { route: route() ?? "" })
      : language.t("usageReset.confirm.noRoute")

  // The person decides here, so the last reset is named here too, not only in the button tooltip.
  const lastText = () => {
    const at = props.last

    if (!at) return language.t("usageReset.noReset")

    const time = resetTimeText(at)

    return time ? language.t("usageReset.lastReset", { time }) : language.t("usageReset.noReset")
  }

  return (
    <Dialog fit containerClass="w-[min(calc(100vw-32px),440px)]!">
      <DialogHeader hideClose>
        <DialogTitleGroup
          title={language.t("usageReset.confirm.title")}
          description={language.t("usageReset.confirm.description")}
        />
      </DialogHeader>
      <DialogBody>
        <div class="flex flex-col gap-1 px-4 text-[12px] leading-4 text-v2-text-text-faint">
          <p class="m-0">{lastText()}</p>
          <p class="m-0 break-all">{routeText()}</p>
          <p class="m-0">{language.t("usageReset.confirm.safe")}</p>
        </div>
      </DialogBody>
      <DialogFooter>
        <Button variant="ghost" autofocus onClick={() => dialog.close()}>
          {language.t("common.cancel")}
        </Button>
        <Button variant="neutral" onClick={props.onConfirm}>
          {language.t("usageReset.confirm.action")}
        </Button>
      </DialogFooter>
    </Dialog>
  )
}

export function UsageResetDialog(props: { state: OpenState; onRetry: () => void }) {
  const dialog = useDialog()
  const language = useLanguage()
  const platform = usePlatform()
  const [copied, setCopied] = createSignal(false)
  const [hasLog, setHasLog] = createSignal(false)

  // A failed reset is exactly when support asks for the log, so the button needs the same offer as
  // a finished one. An empty log means no reset has written anything yet, and then there is nothing
  // to copy.
  onMount(async () => {
    const log = await platform.getUsageResetLog?.().catch(() => undefined)

    setHasLog(Boolean(log))
  })

  const missing = () => props.state.status === "missing"
  const failure = () => (props.state.status === "failed" ? props.state : undefined)
  const report = () => (props.state.status === "reported" ? props.state.outcome : undefined)

  // The install command stays literal: it is a code token, not copy, and it only exists per platform.
  const command = () => {
    if (platform.platform !== "desktop") return undefined

    if (platform.os === "windows") return "winget install Cloudflare.Warp"

    if (platform.os === "macos") return "brew install --cask cloudflare-warp"

    return undefined
  }

  const description = () => {
    const value = failure()

    if (value) return language.t(failureKey(value.reason))

    if (props.state.status === "reported")
      return props.state.outcome.interrupted
        ? language.t("usageReset.report.interrupted", { stage: props.state.outcome.interrupted })
        : language.t(
            props.state.outcome.ok
              ? "usageReset.report.ok.description"
              : "usageReset.report.failed.description",
          )

    return language.t("usageReset.missing.description")
  }

  const retry = () => {
    dialog.close()
    props.onRetry()
  }

  const copyLog = async () => {
    const log = await platform.getUsageResetLog?.().catch(() => undefined)

    if (!log) return

    await platform.writeClipboardText?.(log).catch(() => undefined)
    setCopied(true)
  }

  return (
    <Dialog fit containerClass="w-[min(calc(100vw-32px),460px)]!">
      <DialogHeader hideClose>
        <DialogTitleGroup title={title()} description={description()} />
      </DialogHeader>
      <DialogBody>
        <div class="flex flex-col gap-3 px-4">
          <Show when={missing()}>
            <Show when={command()}>
              {(value) => (
                <div class="flex items-center gap-2 rounded-md border border-v2-border-border-base bg-v2-background-bg-base px-2.5 py-2">
                  <Icon name="outline-code-brackets" size="small" class="shrink-0 text-v2-text-text-faint" />
                  <code
                    dir="ltr"
                    class="min-w-0 overflow-x-auto font-mono text-[12px] leading-4 text-v2-text-text-muted"
                  >
                    {value()}
                  </code>
                </div>
              )}
            </Show>
            <Button
              variant="outline"
              icon="outline-square-arrow"
              onClick={() => platform.openExternal("https://1.1.1.1/")}
            >
              {language.t("usageReset.download")}
            </Button>
          </Show>
          <Show when={failure()?.detail}>
            {(detail) => (
              <pre
                dir="ltr"
                class="m-0 max-h-40 overflow-auto break-all whitespace-pre-wrap rounded-md border border-v2-border-border-base bg-v2-background-bg-base p-2 font-mono text-[12px] leading-4 text-v2-text-text-faint"
              >
                {detail()}
              </pre>
            )}
          </Show>
          <Show when={report()}>{(value) => <OutcomeRows outcome={value()} />}</Show>
        </div>
      </DialogBody>
      <DialogFooter>
        <Show when={report() || hasLog()}>
          <Button variant="ghost" icon="check" onClick={() => void copyLog()}>
            {language.t(copied() ? "usageReset.report.copied" : "usageReset.report.copy")}
          </Button>
        </Show>
        <Show
          when={failure()}
          fallback={
            <Button variant="neutral" autofocus onClick={() => dialog.close()}>
              {language.t("common.close")}
            </Button>
          }
        >
          <Button variant="ghost" autofocus onClick={() => dialog.close()}>
            {language.t("common.cancel")}
          </Button>
          <Button variant="neutral" onClick={retry}>
            {language.t("usageReset.retry")}
          </Button>
        </Show>
      </DialogFooter>
    </Dialog>
  )

  function title() {
    if (missing()) return language.t("usageReset.missing.title")

    if (props.state.status === "reported")
      return language.t(
        props.state.outcome.ok ? "usageReset.report.ok.title" : "usageReset.report.failed.title",
      )

    return language.t("usageReset.failed.title")
  }
}

// The report is a small table, not prose: what moved, on which route, and how long it took.
function OutcomeRows(props: {
  outcome: Extract<UsageResetState, { status: "reported" }>["outcome"]
}) {
  const language = useLanguage()

  const seconds = () => {
    const value = props.outcome.durationMs

    if (value === undefined) return undefined

    return String(Math.max(0, Math.round(value / 1000)))
  }

  return (
    <div class="flex flex-col gap-1.5 rounded-md border border-v2-border-border-base bg-v2-background-bg-base px-2.5 py-2">
      <Show when={props.outcome.ip && props.outcome.previous}>
        <Row label={language.t("usageReset.report.ip")}>
          <span dir="ltr" class="font-mono">
            {props.outcome.previous} → {props.outcome.ip}
          </span>
        </Row>
      </Show>
      <Show when={props.outcome.ip && !props.outcome.previous}>
        <Row label={language.t("usageReset.report.ip")}>
          <span dir="ltr" class="font-mono">
            {props.outcome.ip}
          </span>
        </Row>
      </Show>
      <Show when={props.outcome.via}>
        {(via) => <Row label={language.t("usageReset.report.via")}>{language.t(viaKey(via()))}</Row>}
      </Show>
      <Show when={props.outcome.tries}>
        {(tries) => (
          <Row label={language.t("usageReset.report.tries")}>
            {String(tries())}
          </Row>
        )}
      </Show>
      <Show when={seconds()}>
        {(value) => (
          <Row label={language.t("usageReset.report.duration")}>
            {language.t("usageReset.report.seconds", { seconds: value() })}
          </Row>
        )}
      </Show>
    </div>
  )
}

function Row(props: { label: string; children: JSX.Element }) {
  return (
    <div class="flex items-center justify-between gap-3 text-[12px] leading-4">
      <span class="text-v2-text-text-faint">{props.label}</span>
      <span class="min-w-0 truncate text-v2-text-text-muted">{props.children}</span>
    </div>
  )
}

function viaKey(via: string) {
  if (via === "tor") return "usageReset.report.via.tor" as const

  if (via === "warp") return "usageReset.report.via.warp" as const

  return "usageReset.report.via.direct" as const
}

function failureKey(reason: UsageResetFailure) {
  if (reason === "managed") return "usageReset.failed.managed" as const

  if (reason === "busy") return "usageReset.failed.busy" as const

  if (reason === "command") return "usageReset.failed.command" as const

  if (reason === "folder") return "usageReset.failed.folder" as const

  return "usageReset.failed.verify" as const
}
