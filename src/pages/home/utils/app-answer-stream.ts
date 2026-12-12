import { conversationAPI, type CompletionRequest } from '@/api/conversation'
import {
  mergeFrameReferences,
  readFrameReferences,
} from '@/lib/chat/answer-references'
import {
  assertSSEResponse,
  consumeStreamingAnswerChunk,
  createInitialStreamingAnswerState,
  readSSEStream,
  type SSEEnvelope,
} from '@/lib/streaming'
import type { ChatMessage } from '../types'
import { answerVerdict, type AnswerVerdict } from './answer-status'

type AnswerUpdate = (messages: ChatMessage[]) => ChatMessage[]

interface AppAnswerOptions {
  request: CompletionRequest
  signal: AbortSignal
  messageId: string
  onFrame: (verdict: AnswerVerdict, update?: AnswerUpdate) => void
}

/** 应用对话的协议层只生成本轮更新。写入与停止由持有该次请求的会话决定。 */
export async function streamAppAnswer({
  request,
  signal,
  messageId,
  onFrame,
}: AppAnswerOptions) {
  const response = await conversationAPI.completion(request, { signal })
  if (signal.aborted) return { reason: 'aborted' } as const
  await assertSSEResponse(response)
  let state = createInitialStreamingAnswerState()
  return readSSEStream<SSEEnvelope>(response, {
    signal,
    onEvent: (data) => {
      if (state.phase !== 'streaming' || signal.aborted) return
      const chunk = consumeStreamingAnswerChunk(state, data, {
        textMode: 'rest',
      })
      state = chunk.nextState
      const verdict = answerVerdict(state)
      if (chunk.isDone) return onFrame(verdict)

      // 只有未失败的最终快照能清空已有引用。失败帧保留此前已生成的可读正文。
      const incoming =
        state.failure?.kind === 'error_frame'
          ? null
          : readFrameReferences(chunk.payload)
      const authoritative = chunk.isFinal && state.phase !== 'failed'
      const { content, thinking } = state
      onFrame(verdict, (messages) => {
        const index = messages.findIndex((message) => message.id === messageId)
        if (index < 0) return messages
        const target = messages[index]
        const previous = target.references ?? []
        const references = mergeFrameReferences(
          previous,
          incoming,
          authoritative,
        )
        if (
          target.content === content &&
          (target.thinking ?? '') === thinking &&
          previous === references
        )
          return messages

        const next = [...messages]
        next[index] = { ...target, content, thinking, references }
        return next
      })
    },
  })
}
