import { readDocIds } from '@/lib/chat/document-scope'
import { storedTurns } from '@/lib/chat/session-turn'
import { historyModelIdentities } from '@/lib/model-identity'
import type { ChatMessage } from '../types'
import type { ConversationHistoryMessage } from './chat-reference-helpers'
import { answerIdOf } from './home-context'

// Only the product's own image turns consist entirely of generated files.
// Retain ordinary markdown (including captions) on every other response.
function historyImages(message: {
  content?: string
  role?: string
  generated_files?: unknown
}) {
  const files: unknown = message.generated_files
  if (message.role !== 'assistant' || !Array.isArray(files) || !files.length)
    return
  const ids: string[] = []
  const links: string[] = []
  for (const file of files) {
    if (
      typeof file?.id !== 'string' ||
      !/^[a-f0-9]{32}$/.test(file.id) ||
      typeof file.name !== 'string' ||
      file.url !== `/api/v1/documents/runtime/${file.id}/image`
    )
      return
    ids.push(file.id)
    links.push(`![${file.name}](${file.url})`)
  }
  if (links.join('\n\n') === message.content) return ids
  return undefined
}

/** The server stores seconds, and only for answers. */
const storedTime = (seconds: unknown) => {
  const time = new Date(typeof seconds === 'number' ? seconds * 1000 : NaN)
  return time.getTime() > 0 ? time.toISOString() : undefined
}

export async function toChatMessages(detail: unknown): Promise<ChatMessage[]> {
  const { messages: history, reference } =
    (detail as { messages?: unknown; reference?: unknown } | null) ?? {}
  if (!Array.isArray(history) || !history.length) return []
  const references =
    (Array.isArray(reference) && reference.length > 0) ||
    history.some((message: ConversationHistoryMessage) => message?.reference)
      ? (await import('./chat-reference-helpers')).alignHistoryReferences(
          history,
          reference,
        )
      : []
  const turns = storedTurns(history)
  const identities = historyModelIdentities(history)
  // 服务端给同一轮的问和答相同 id；消息 id 是更新与渲染的身份，必须唯一。
  // 同一条消息每次载入都得到同一个 id，阅读位置靠它找回
  const seen = new Set<string>()
  return history.map((msg: ConversationHistoryMessage, index) => {
    const id =
      [msg.id, msg.id && answerIdOf(msg.id)].find(
        (candidate) => candidate && !seen.has(candidate),
      ) || `history-${index}`
    seen.add(id)
    return {
      id,
      turn: turns[index],
      modelIdentity: identities[index],
      role: msg.role === 'assistant' ? 'assistant' : 'user',
      generatedImages: historyImages(msg),
      content: msg.content || '',
      timestamp: storedTime(msg.created_at),
      references: references[index] ?? [],
      docIds: readDocIds(msg.doc_ids),
    }
  })
}
