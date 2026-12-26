import type { DialogApp } from '@/types/api'

/** The chat service enters retrieval only for a knowledge prompt. */
export function hasKnowledgeSearch(
  app?: DialogApp | null,
  saved?: { kbIds: string[]; systemPrompt: string },
) {
  if (!app || !(saved?.kbIds ?? app.kb_ids)?.length) return false
  const prompt = app.prompt_config
  return Boolean(
    (saved?.systemPrompt ?? prompt?.system)?.includes('{knowledge}') ||
    prompt?.parameters?.some(({ key }) => key === 'knowledge'),
  )
}
