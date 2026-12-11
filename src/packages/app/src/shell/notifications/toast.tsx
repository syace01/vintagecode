import { Icon, type IconProps } from "@opencode/ui/icon"
import { Toast, showToast, toaster, type ToastOptions } from "@opencode/ui/toast"
import { createEffect, onCleanup, onMount, type JSX } from "solid-js"
import { Predicate } from "effect"
import { useLanguage } from "@/runtime/i18n/language"
import {
  acknowledgeLocalStorageNotice,
  localStorageFull,
  localStorageNoticePending,
  MIGRATION_BACKUP_NOTICE,
  migrationBackupPending,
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

  // The reset report is read once by `UsageResetButton`, which shows it as a dialog with the route
  // and duration. Reading it here as well would consume it first and leave the dialog empty.

  // A write can fail before this region mounts, so the notice waits in storage state until shown once.
  createEffect(() => {
    if (!localStorageNoticePending()) return
    // The reason is read before the notice is marked shown; a full disk says so, any other cause stays general.
    const full = localStorageFull()
    acknowledgeLocalStorageNotice()
    showAppToast({
      variant: "error",
      title: language.t(full ? "toast.storage.full.title" : "toast.storage.writeFailed.title"),
      description: language.t(full ? "toast.storage.full.description" : "toast.storage.writeFailed.description"),
    })
  })

  // A start that moved old settings to the new format kept a copy; the person is told once, because a
  // silent migration is a change they did not ask for.
  createEffect(() => {
    if (!migrationBackupPending()) return
    try {
      localStorage.removeItem(MIGRATION_BACKUP_NOTICE)
    } catch {
      // A blocked storage leaves the flag; the notice shows again next start, which is harmless.
    }
    showAppToast({
      title: language.t("toast.migration.backup.title"),
      description: language.t("toast.migration.backup.description"),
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

  // Escape closes whatever toast is in front, so a message never waits out its timer or a hunt for a close button.
  onMount(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return

      toaster.dismiss()
    }

    window.addEventListener("keydown", onKey)
    onCleanup(() => window.removeEventListener("keydown", onKey))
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
