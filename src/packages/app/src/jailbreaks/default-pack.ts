import content from "./tsundere.md?raw"

/**
 * The prompt VintageCode ships with: one built-in pack, selected and applied by
 * default so a fresh install starts with it. The stable id keeps its selection
 * across restarts; the text lives in tsundere.md so it can be edited as prose.
 *
 * It is the priority pack. Other packs stack behind it (see `sync.ts`), and the
 * tsundere sheet wins any conflict.
 */
export const DefaultJailbreak = {
  id: "tsundere",
  name: "Tsundere",
  content,
}
