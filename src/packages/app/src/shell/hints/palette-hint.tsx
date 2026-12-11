import { onCleanup, onMount } from "solid-js"
import { useLanguage } from "@/runtime/i18n/language"
import { useCommand } from "@/shell/commands/command"
import { showToast } from "@/shell/notifications/toast"
import { markPaletteHintShown, paletteHintDue } from "./palette-hint-state"

/**
 * One toast on the first start that says how to open the command palette. Commands register while the
 * shell renders, so the chord is read a moment later; a shell with no palette command says nothing.
 */
export function PaletteHint() {
  const command = useCommand()
  const language = useLanguage()

  onMount(() => {
    if (!paletteHintDue()) return

    const timer = setTimeout(() => {
      const keys = command.keybindParts("command.palette").join(" ")

      if (!keys) return

      markPaletteHintShown()
      showToast({
        title: language.t("hints.palette.title"),
        description: language.t("hints.palette.description", { keys }),
        duration: 8000,
      })
    }, 1_500)

    onCleanup(() => clearTimeout(timer))
  })

  return null
}
