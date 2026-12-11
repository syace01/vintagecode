import { useLanguage } from "@/runtime/i18n/language"
import { usePlatform } from "@/runtime/platform/platform"
import { useCommand } from "@/shell/commands/command"
import { showToast } from "@/shell/notifications/toast"
import { keyLabel } from "./label"

/**
 * A palette entry that says how long the key lasts, without opening the gate. The toast holds the same
 * words as the corner line, and nothing that could identify the person.
 */
export function KeyTimeCommand() {
  const command = useCommand()
  const language = useLanguage()
  const platform = usePlatform()

  command.register("key-time", () => [
    {
      id: "license.keyTime",
      title: "Show key time left",
      category: language.t("command.category.settings"),
      onSelect: async () => {
        const status = await platform.licenseStatus?.().catch(() => undefined)

        showToast({ title: keyLabel(status) })
      },
    },
  ])

  return null
}
