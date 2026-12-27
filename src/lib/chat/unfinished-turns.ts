import type { SessionTurn } from './session-turn'

interface ThreadMessage {
  role: string
  content: string
  id?: string
  turn?: SessionTurn
}

/**
 * The service keeps a turn once its answer is complete. A question whose
 * answer was stopped, broke off or never came exists only on this page, so
 * reading the conversation again must not take it away. Returns the `saved`
 * thread with those turns of the `shown` one in their places.
 *
 * What the service did store wins. There are two exceptions. A part of an answer
 * may only have been handed on with an edited history: the service does not
 * know that it was cut off, and has no time of its own for it. And an edited
 * question keeps its id: until the new one is answered, the service has the
 * old one.
 */
export function withUnfinishedTurns<M extends ThreadMessage>(
  saved: M[],
  shown: readonly M[],
  isUnfinished: (answer: M) => boolean,
): M[] {
  const messages = [...saved]
  const known = new Set(shown.map(({ id }) => id))
  // An earlier try at the same question that was stored after all.
  const answeredBefore = new Set(
    saved
      .filter(({ role, id }) => role === 'user' && !known.has(id))
      .map(({ content }) => content),
  )
  // From the end: each turn goes in front of the next one both have.
  let next = messages.length
  for (let index = shown.length - 1; index > 0; index--) {
    const question = shown[index - 1]
    const answer = shown[index]
    if (question.role !== 'user' || answer.role !== 'assistant') continue
    if (!question.id) continue
    const at = messages.findIndex(
      ({ role, id }) => role === 'user' && id === question.id,
    )
    if (at < 0) {
      if (isUnfinished(answer) && !answeredBefore.has(question.content))
        messages.splice(next, 0, question, answer)
      continue
    }
    next = at
    const stored: M | undefined = messages[at + 1]
    const isCutOff =
      messages[at].content !== question.content ||
      stored?.role !== 'assistant' ||
      (!stored.turn?.created_at && stored.content === answer.content)
    if (isUnfinished(answer) && isCutOff)
      messages.splice(
        at,
        stored?.role === 'assistant' ? 2 : 1,
        question,
        answer,
      )
  }
  return messages
}
