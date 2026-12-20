/**
 * API key prefixes that name their provider. Longer prefixes come first:
 * "sk-ant-" and "sk-or-" must win over the bare "sk-" many vendors share,
 * which is why a bare "sk-" key is not attributed to anyone.
 */
const KEY_PREFIXES: readonly (readonly [prefix: string, provider: string])[] = [
  ['api-key-kling-', 'Kling'],
  ['sk-ant-', 'Anthropic'],
  ['sk-or-', 'OpenRouter'],
  ['sk-proj-', 'OpenAI'],
  ['AIza', 'Gemini'],
  ['gsk_', 'Groq'],
  ['xai-', 'xAI'],
  ['nvapi-', 'NVIDIA'],
  ['hf_', 'HuggingFace'],
  ['jina_', 'Jina'],
  ['pplx-', 'Perplexity'],
  ['r8_', 'Replicate'],
]

/** A pasted key is one token of printable characters, long enough to be real. */
const KEY_SHAPE = /^[\w.\-:]{20,}$/

/**
 * The provider a pasted API key belongs to, among `available` provider
 * names, or `null`. Runs in the browser only: the key is never sent anywhere
 * to be recognised.
 */
export function detectKeyProvider(
  text: string,
  available: readonly string[],
): string | null {
  const key = text.trim()
  if (!KEY_SHAPE.test(key)) return null
  const match = KEY_PREFIXES.find(([prefix]) => key.startsWith(prefix))
  if (!match) return null
  const wanted = match[1].toLowerCase()
  return available.find((name) => name.toLowerCase() === wanted) ?? null
}
