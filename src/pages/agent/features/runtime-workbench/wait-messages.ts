import type { RuntimeAttachment, RuntimeMessage } from './types'
import {
  normalizeRuntimeAwaitingInputs,
  normalizeRuntimeAttachments,
} from './utils'

/** Keep ordering evidence on the source row, independently of stream status. */
export function applyRuntimeUserInputs(
  message: RuntimeMessage,
  payload: Record<string, unknown>,
): RuntimeMessage {
  return {
    ...message,
    tips: typeof payload.tips === 'string' ? payload.tips : message.tips,
    awaitingInputs: normalizeRuntimeAwaitingInputs(payload.inputs),
    separateInputPrompt: message.answerCompleted === true && !!message.content,
    isStreaming: false,
  }
}

/**
 * The two rows an answer was split into, kept while that answer is unchanged
 * so the interface can tell which rows a write touched.
 */
export type RuntimeRowCache = WeakMap<
  RuntimeMessage,
  { waitId: string; rows: RuntimeMessage[] }
>

/** Display rows retain both their local source ID and the real SSE message ID. */
export function splitRuntimeMessages(
  messages: RuntimeMessage[],
  cache?: RuntimeRowCache,
): RuntimeMessage[] {
  const ids = new Set(messages.map((message) => message.id))
  return messages.flatMap((message) => {
    if (message.role !== 'assistant' || !message.separateInputPrompt)
      return [message]
    let waitId = JSON.stringify(['agent-input-prompt', message.id])
    while (ids.has(waitId)) waitId += ':'
    ids.add(waitId)
    const cached = cache?.get(message)
    if (cached?.waitId === waitId) return cached.rows
    const rows: RuntimeMessage[] = [
      { ...message, awaitingInputs: undefined, tips: undefined },
      {
        id: waitId,
        sourceMessageId: message.id,
        role: 'assistant' as const,
        content: '',
        tips: message.tips,
        awaitingInputs: message.awaitingInputs,
        messageId: message.messageId,
        taskId: message.taskId,
        isStreaming: false,
      },
    ]
    cache?.set(message, { waitId, rows })
    return rows
  })
}

export function clearRuntimeAwaitingInputs(
  messages: RuntimeMessage[],
  displayId: string,
): RuntimeMessage[] {
  const row = splitRuntimeMessages(messages).find(
    (message) => message.id === displayId,
  )
  if (!row) return messages
  const sourceId = row.sourceMessageId ?? row.id
  return messages.map((message) =>
    message.id === sourceId
      ? { ...message, awaitingInputs: undefined }
      : message,
  )
}

export function mergeRuntimeAttachments(
  existing: RuntimeAttachment[] = [],
  ...payloads: unknown[]
): RuntimeAttachment[] {
  const result = [...existing]
  for (const file of payloads.flatMap(normalizeRuntimeAttachments)) {
    if (
      !result.some((item) => {
        // One document can appear in message_end, workflow_finished
        // and the stored transcript with different URL metadata.
        const docId = file.doc_id || file.docId
        const existingId = item.doc_id || item.docId
        if (docId || existingId)
          return typeof docId === 'string' && docId === existingId
        return (
          (file.id !== undefined || file.url !== undefined) &&
          item.id === file.id &&
          item.name === file.name &&
          item.url === file.url
        )
      })
    )
      result.push(file)
  }
  return result
}

export function completeRuntimeMessage(
  message: RuntimeMessage,
  data: unknown,
): RuntimeMessage {
  const payload =
    typeof data === 'object' && data !== null
      ? (data as Record<string, unknown>)
      : {}
  return {
    ...message,
    answerCompleted: true,
    ...(payload.auto_play === true ? { autoPlay: true } : {}),
    reference: payload.reference ?? message.reference,
    files: mergeRuntimeAttachments(
      message.files,
      payload.attachment,
      payload.downloads,
    ),
    isStreaming: false,
  }
}
