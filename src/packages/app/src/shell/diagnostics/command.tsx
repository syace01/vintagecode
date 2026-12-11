import { useDialog } from "@opencode/ui/context/dialog"
import { useLanguage } from "@/runtime/i18n/language"
import { usePlatform } from "@/runtime/platform/platform"
import { useCommand } from "@/shell/commands/command"
import { diagnosticsText } from "./diagnostics"
import { DiagnosticsDialog } from "./page"

// The title stays literal on purpose: it is a support aid, and adding a translated key to every locale
// for it would cost more than it returns.
const TITLE = "Copy diagnostics"

/**
 * A palette entry that copies a short support note. It holds the build, the system and the route, and
 * nothing that could be a secret, so it can go into a public issue.
 */
export function DiagnosticsCommand() {
  const command = useCommand()
  const language = useLanguage()
  const platform = usePlatform()
  const dialog = useDialog()

  command.register("diagnostics", () => [
    {
      id: "app.diagnostics.page",
      title: "Show diagnostics",
      category: language.t("command.category.settings"),
      onSelect: () => void dialog.show(() => <DiagnosticsDialog />),
    },
    {
      id: "app.diagnostics",
      title: TITLE,
      category: language.t("command.category.settings"),
      onSelect: async () => {
        const route = await platform.getUsageResetRoute?.().catch(() => undefined)
        const text = diagnosticsText({
          version: platform.version,
          os: platform.os,
          route: route?.proxy,
        })

        await (platform.writeClipboardText?.(text) ?? navigator.clipboard.writeText(text))
      },
    },
  ])

  return null
}
