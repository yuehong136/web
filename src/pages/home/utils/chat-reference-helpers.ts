import {
  extractReferencesFromSSEData,
  type ReferenceChunk,
} from '@/utils/reference-replacer'

export interface ConversationHistoryMessage {
  id?: string
  role?: string
  content?: string
  created_at?: unknown
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/**
 * 历史回答的引用，下标与 `messages` 一致；用户消息与对不上的回答为 undefined。
 *
 * 历史消息不带引用，引用在会话级平行数组 `reference[]` 里，每次成功完成的
 * completion 追加一组；停止、失败的回合不追加，却会随下一次请求的历史写回
 * `message`，重新生成又只追加不截断。所以只在"非开场白的助手消息数 = 引用组数"
 * 时按顺序对应，对不上一律不挂（宁可不显示也不显示错）。开场白是位于首条的助手
 * 消息；其他客户端写回的历史可能没有开场白，首条是用户消息时不跳过任何回答。
 * 计数相等只是必要条件：重新生成多出的一组与失败回合多出的一条恰好抵消时仍会错位，
 * 根治需要服务端把引用嵌进消息。
 */
export const alignHistoryReferences = (
  messages: readonly ConversationHistoryMessage[],
  groups: unknown,
): Array<ReferenceChunk[] | undefined> => {
  const aligned: Array<ReferenceChunk[] | undefined> = messages.map(
    () => undefined,
  )
  if (!Array.isArray(groups)) return aligned
  const answers = messages.flatMap((message, index) =>
    index > 0 && message?.role === 'assistant' ? [index] : [],
  )
  if (answers.length !== groups.length) return aligned
  answers.forEach((messageIndex, groupIndex) => {
    const group: unknown = groups[groupIndex]
    aligned[messageIndex] = isRecord(group)
      ? extractReferencesFromSSEData({ reference: group })
      : []
  })
  return aligned
}

// 标记检测与其他对话入口共用
export { hasCitationMarkers } from '@/utils/reference-utils'
