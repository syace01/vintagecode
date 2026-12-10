import { Icon, type IconProps } from "@opencode/ui/icon"
import { Toast, showToast, type ToastOptions } from "@opencode/ui/toast"
import { createEffect, onMount, type JSX } from "solid-js"
import { Predicate } from "effect"
import { useLanguage } from "@/runtime/i18n/language"
import { usePlatform } from "@/runtime/platform/platform"
import {
  acknowledgeLocalStorageNotice,
  localStorageNoticePending,
} from "@/runtime/persistence/storage"
import {
  acknowledgeUsageAutoContinue,
  usageAutoContinueNotice,
} from "@/runtime/persistence/usage-notice"

type AppToastOptions = Omit<ToastOptions, "icon"> & {
  icon?: IconProps["name"]
}

export function ToastRegion() {
  const language = useLanguage()
  const platform = usePlatform()

  // The reset console runs while this app is closed, so it leaves its outcome on disk. The first
  // boot after a reset reads it once and says what happened, which neither app did before.
  onMount(async () => {
    const report = await platform.getUsageResetReport?.().catch(() => undefined)

    if (!report) return

    const details = report.ok
      ? report.ip && report.previous
        ? language.t("usageReset.report.ok.changed", { ip: report.ip, previous: report.previous })
        : report.ip
          ? language.t("usageReset.report.ok.ip", { ip: report.ip })
          : language.t("usageReset.report.ok.description")
      : language.t("usageReset.report.failed.description")

    showAppToast({
      variant: report.ok ? "success" : "error",
      title: language.t(report.ok ? "usageReset.report.ok.title" : "usageReset.report.failed.title"),
      description: details,
    })
  })

  // A write can fail before this region mounts, so the notice waits in storage state until shown once.
  createEffect(() => {
    if (!localStorageNoticePending()) return
    acknowledgeLocalStorageNotice()
    showAppToast({
      variant: "error",
      title: language.t("toast.storage.writeFailed.title"),
      description: language.t("toast.storage.writeFailed.description"),
    })
  })

  // The usage reset replay reports through a signal, so the notice translates here with the language context.
  createEffect(() => {
    const notice = usageAutoContinueNotice()

    if (!notice) return

    acknowledgeUsageAutoContinue()
    showAppToast({
      variant: notice === "failed" ? "error" : "success",
      title: language.t(notice === "failed" ? "usageAutoContinue.failed.title" : "usageAutoContinue.resumed.title"),
      description: language.t(
        notice === "failed" ? "usageAutoContinue.failed.description" : "usageAutoContinue.resumed.description",
      ),
    })
  })

  return <Toast.Region />
}

function showAppToast(options: AppToastOptions | string) {
  if (Predicate.isString(options)) return showToast(options)

  return showToast({
    ...options,
    icon: resolveIcon(options.icon, options.variant),
    actions: options.actions?.map((action) => ({
      ...action,
      variant: action.onClick === "dismiss" ? "secondary" : "primary",
    })),
  })
}

export { showAppToast as showToast }

function resolveIcon(icon: IconProps["name"] | undefined, variant: ToastOptions["variant"]) {
  const name = icon ?? (variant === "success" ? "check" : undefined)

  if (!name) return undefined

  // SAFETY: Solid resolves a function child as a JSX accessor under the toast's render owner, not this imperative
  // call site, so the accessor stands in for the element.
  // oxlint-disable-next-line anti-slop/no-chained-type-assertions -- see SAFETY above
  return (() => <Icon name={name} />) as unknown as JSX.Element
}
