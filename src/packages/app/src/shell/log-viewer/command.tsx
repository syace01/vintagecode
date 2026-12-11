import { useDialog } from "@opencode/ui/context/dialog"
import { useLanguage } from "@/runtime/i18n/language"
import { usePlatform } from "@/runtime/platform/platform"
import { useCommand } from "@/shell/commands/command"
import { LogDialog } from "./page"

/**
 * A palette entry for the log viewer. A platform without a log reader does nothing on select, so the
 * entry never opens an empty page.
 */
export function LogCommand() {
  const command = useCommand()
  const language = useLanguage()
  const platform = usePlatform()
  const dialog = useDialog()

  command.register("log-viewer", () => [
    {
      id: "app.log.view",
      title: "Show log",
      category: language.t("command.category.settings"),
      onSelect: () => {
        if (!platform.readDebugLog) return

        void dialog.show(() => <LogDialog />)
      },
    },
  ])

  return null
}
