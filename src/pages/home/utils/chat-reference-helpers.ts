import {
  extractReferencesFromSSEData,
  type ReferenceChunk,
} from '@/utils/reference-replacer'

export interface ConversationHistoryMessage {
  id?: string
  role?: string
  content?: string
  created_at?: unknown
  reference?: unknown
  doc_ids?: unknown
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/**
 * Use a reply's own source snapshot first, including an explicit empty list.
 * Stored groups have a slot per reply after the optional prologue. Errors
 * are failure notices, without a reference slot.
 * Keep slots for interrupted turns, but never borrow a group for a blank reply.
 */
export const alignHistoryReferences = (
  messages: readonly ConversationHistoryMessage[],
  groups: unknown,
): Array<ReferenceChunk[] | undefined> => {
  const aligned = messages.map((message) => {
    const reference = message?.reference
    return message?.role === 'assistant' &&
      isRecord(reference) &&
      Object.keys(reference).length > 0
      ? extractReferencesFromSSEData({ reference })
      : undefined
  })
  if (!Array.isArray(groups)) return aligned
  const answers = messages.flatMap((message, index) =>
    index > 0 &&
    message?.role === 'assistant' &&
    !(
      typeof message.content === 'string' &&
      message.content.trimStart().startsWith('**ERROR**:')
    )
      ? [index]
      : [],
  )
  if (answers.length !== groups.length) return aligned
  answers.forEach((messageIndex, groupIndex) => {
    const content = messages[messageIndex].content
    if (
      aligned[messageIndex] !== undefined ||
      typeof content !== 'string' ||
      !content.trim()
    )
      return
    const reference: unknown = groups[groupIndex]
    aligned[messageIndex] = isRecord(reference)
      ? extractReferencesFromSSEData({ reference })
      : []
  })
  return aligned
}

// 标记检测与其他对话入口共用
export { hasCitationMarkers } from '@/utils/reference-utils'
