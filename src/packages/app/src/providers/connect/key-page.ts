/**
 * The page where a person makes a key for one provider. One file, so a changed address is a one-line fix
 * and every address can be checked at once. A provider with no known page gets no link — a wrong link is
 * worse than no link.
 */
const PAGES: Record<string, string> = {
  openai: "https://platform.openai.com/api-keys",
  anthropic: "https://console.anthropic.com/settings/keys",
  google: "https://aistudio.google.com/app/apikey",
  gemini: "https://aistudio.google.com/app/apikey",
  openrouter: "https://openrouter.ai/keys",
  groq: "https://console.groq.com/keys",
  mistral: "https://console.mistral.ai/api-keys",
  deepseek: "https://platform.deepseek.com/api_keys",
  xai: "https://console.x.ai/team/default/api-keys",
  together: "https://api.together.ai/settings/api-keys",
  cerebras: "https://cloud.cerebras.ai/",
  fireworks: "https://fireworks.ai/account/api-keys",
  perplexity: "https://www.perplexity.ai/settings/api",
}

/** Letters and digits only, so "Open Router", "open-router" and "openrouter" are the same provider. */
const flat = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, "").replace(/(tokenplan|api)$/, "")

const BY_FLAT = new Map(Object.entries(PAGES).map(([id, url]) => [flat(id), url]))

/** The key page for a provider, looked up by its id or by the name shown on screen. */
export function keyPage(provider: string): string | undefined {
  return BY_FLAT.get(flat(provider))
}

export const KEY_PAGES = PAGES
