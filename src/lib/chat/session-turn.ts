import type { ConversationSessionMessage } from '@/api/conversation'

/** What the server keeps with a saved answer besides its text. */
export type SavedAnswer = {
  thumbup?: boolean
  feedback?: string
  /** When it was saved, in Unix seconds. */
  created_at?: number
}

export interface SessionTurn extends SavedAnswer {
  /** Server id of the question and answer. Display row ids may differ. */
  id: string
}

/**
 * An edited or regenerated history replaces the stored one as it is sent, so
 * each answer in it takes back what the server gave with it.
 */
export const savedAnswer = ({
  thumbup,
  feedback,
  created_at,
}: SavedAnswer = {}): SavedAnswer => ({ thumbup, feedback, created_at })

/** Only an unambiguous saved question followed by its matching answer is editable. */
export function storedTurns(messages: readonly ConversationSessionMessage[]) {
  const counts = new Map<string, number>()
  for (const { id } of messages)
    if (id) counts.set(id, (counts.get(id) ?? 0) + 1)
  return messages.map(
    (
      { role, id, thumbup, feedback, created_at },
      index,
    ): SessionTurn | undefined => {
      const previous = messages[index - 1]
      if (
        role !== 'assistant' ||
        typeof id !== 'string' ||
        !/^[\w-]+$/.test(id) ||
        counts.get(id) !== 2 ||
        previous?.role !== 'user' ||
        previous.id !== id
      )
        return undefined
      return {
        id,
        thumbup: typeof thumbup === 'boolean' ? thumbup : undefined,
        feedback: typeof feedback === 'string' ? feedback : undefined,
        ...(typeof created_at === 'number' && { created_at }),
      }
    },
  )
}

/** The same id can exist in a subsequent load. Only mutate the exact answer that submitted. */
export function applyTurnChange<
  M extends { role: string; id?: string; turn?: SessionTurn },
>(messages: M[], original: SessionTurn, updated: SessionTurn | null): M[] {
  const index = messages.findIndex(
    (m) => m.role === 'assistant' && m.turn === original,
  )
  const previous = messages[index - 1]
  if (previous?.role !== 'user' || previous.id !== original.id) return messages
  if (!updated)
    return [...messages.slice(0, index - 1), ...messages.slice(index + 1)]
  return messages.map((m, i) => (i === index ? { ...m, turn: updated } : m))
}

/**
 * The history a request may carry. A question that got no answer at all stays
 * on screen with its status, but goes to neither the model nor the server:
 * its empty answer would be stored and read as one.
 */
export function withoutUnanswered<M extends { role: string; content: string }>(
  messages: M[],
  hasFailed: (answer: M) => boolean,
): M[] {
  const isUnanswered = (message?: M) =>
    message?.role === 'assistant' &&
    !message.content.trim() &&
    hasFailed(message)
  return messages.filter(
    (message, index) =>
      !isUnanswered(message) &&
      !(message.role === 'user' && isUnanswered(messages[index + 1])),
  )
}
