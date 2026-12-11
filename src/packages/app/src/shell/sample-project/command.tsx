import { useGlobal } from "@/runtime/server/runtime"
import { ServerConnection, useServers } from "@/runtime/server/registry"
import { useLanguage } from "@/runtime/i18n/language"
import { usePlatform } from "@/runtime/platform/platform"
import { useCommand } from "@/shell/commands/command"
import { useTabs } from "@/shell/tabs/tabs"

/**
 * Opens the sample folder a first run leaves behind as a new draft, the same way first launch does. The
 * entry stays out of the list on a platform with no sample, so it never opens nothing.
 */
export function SampleProjectCommand() {
  const command = useCommand()
  const language = useLanguage()
  const platform = usePlatform()
  const global = useGlobal()
  const servers = useServers()
  const tabs = useTabs()

  command.register("sample-project", () => [
    {
      id: "app.sample.open",
      title: "Open the sample project",
      category: language.t("command.category.general"),
      onSelect: async () => {
        if (!platform.sampleProjectPath) return

        const directory = await platform.sampleProjectPath().catch(() => null)

        if (!directory) return
        const conn = servers.visible.find((item) => servers.current(item)) ?? servers.visible[0]

        if (!conn) return
        const key = ServerConnection.key(conn)

        // The folder joins the project list, so it is still there after the draft closes.
        await global.serverCtx(key)?.projects.add(directory).catch(() => undefined)
        tabs.select(await tabs.newDraft({ server: key, directory }))
      },
    },
  ])

  return null
}
