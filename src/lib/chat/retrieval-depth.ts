import type { RetrievalDepth } from '@/api/conversation'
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

/**
 * A saved app preference (including false) belongs to the server.
 * null explicitly follows the app for one turn; undefined starts a new turn.
 */
export function requestedDepth(
  enabled: boolean,
  appPreference?: boolean,
  choice?: RetrievalDepth | null,
): RetrievalDepth | undefined {
  if (!enabled || choice === null) return
  if (choice !== undefined) return choice
  return appPreference == null ? 1 : undefined
}
