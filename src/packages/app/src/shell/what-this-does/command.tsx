import { Button } from "@opencode/ui/button"
import { useDialog } from "@opencode/ui/context/dialog"
import { Dialog, DialogBody, DialogFooter, DialogHeader, DialogTitleGroup } from "@opencode/ui/dialog"
import { For } from "solid-js"
import { useLanguage } from "@/runtime/i18n/language"
import { useCommand } from "@/shell/commands/command"
import { WHAT_THIS_DOES } from "./text"

function WhatThisDoesDialog() {
  const dialog = useDialog()

  return (
    <Dialog fit containerClass="w-[min(calc(100vw-32px),520px)]!">
      <DialogHeader hideClose>
        <DialogTitleGroup title={WHAT_THIS_DOES.title} description="The short answer, with nothing to sign up for." />
      </DialogHeader>
      <DialogBody>
        <ul class="m-0 flex list-disc flex-col gap-2 pl-5 text-[13px] leading-5 text-v2-text-text-base">
          <For each={WHAT_THIS_DOES.lines}>{(line) => <li>{line}</li>}</For>
        </ul>
      </DialogBody>
      <DialogFooter>
        <Button variant="neutral" autofocus onClick={() => dialog.close()}>
          Close
        </Button>
      </DialogFooter>
    </Dialog>
  )
}

/** The palette entry for the short text. It is a dialog, not a page: it is read once and closed. */
export function WhatThisDoesCommand() {
  const command = useCommand()
  const language = useLanguage()
  const dialog = useDialog()

  command.register("what-this-does", () => [
    {
      id: "app.whatThisDoes",
      title: "What this does",
      category: language.t("command.category.help"),
      onSelect: () => void dialog.show(() => <WhatThisDoesDialog />),
    },
  ])

  return null
}
