import { usePlatform } from "@/runtime/platform/platform"
import { useCommand } from "@/shell/commands/command"
import { showToast } from "@/shell/notifications/toast"

/**
 * Puts the first-run flag back so the next start shows the first-run screens again. It exists for testing
 * that flow, so a build that is not a development build does not list it.
 */
export function OnboardingResetCommand() {
  const command = useCommand()
  const platform = usePlatform()

  command.register("onboarding-reset", () => {
    if (!import.meta.env.DEV || !platform.resetOnboarding) return []

    return [
      {
        id: "app.onboarding.reset",
        title: "Reset the first-run screens (dev)",
        onSelect: async () => {
          await platform.resetOnboarding?.().catch(() => undefined)
          showToast({ title: "The first-run screens come back on the next start." })
        },
      },
    ]
  })

  return null
}
