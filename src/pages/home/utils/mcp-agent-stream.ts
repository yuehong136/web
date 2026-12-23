import { verifiedMethodReceipt } from '@/api/method-receipt'
import {
  openMCPChatStream,
  type MCPChatServiceRequest,
} from '@/api/mcp-chat-service'
import {
  assertSSEResponse,
  consumeAgentTimelineEvent,
  createInitialAgentTimelineState,
  normalizeAgentSSEPayload,
  readSSEStream,
  type AgentTimelineState,
  type SSEStreamEnd,
} from '@/lib/streaming'

interface StreamMCPAgentChatOptions {
  request: MCPChatServiceRequest
  signal: AbortSignal
  onMethods?: (receipt: string | null) => void
  onState: (state: AgentTimelineState) => void
}

/**
 * MCP agent chat SSE, on the shared streaming runtime (ARCH-1 phase 2).
 * parseErrorMode is 'throw' to keep this surface's original behavior: a
 * malformed frame aborts the run and surfaces an error to the caller.
 * Resolves with how the transport ended; whether the run completed is read
 * from the timeline state, not from this result.
 */
export const streamMCPAgentChat = async ({
  request,
  signal,
  onState,
  onMethods,
}: StreamMCPAgentChatOptions): Promise<SSEStreamEnd> => {
  const response = await openMCPChatStream(request, {
    url: `${import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000'}/v1/llm/enhanced_chat_sse`,
    signal,
  })

  await assertSSEResponse(response)
  if (request.methods?.length && onMethods) {
    const receipt = await verifiedMethodReceipt(
      request.methods,
      response.headers.get('X-Cairvo-Methods'),
    ).catch(() => null)
    if (!signal.aborted) onMethods(receipt)
  }

  let timelineState = createInitialAgentTimelineState()

  return readSSEStream(response, {
    signal,
    parseErrorMode: 'throw',
    onEvent: (raw) => {
      const events = normalizeAgentSSEPayload(raw)
      if (events.length === 0) return

      const previous = timelineState
      for (const event of events) {
        timelineState = consumeAgentTimelineEvent(timelineState, event)
      }
      if (timelineState === previous) return

      // Honor the submitted preference before storing the turn, even if the
      // server sends details. Keep actual outcomes and IDs for later frames.
      if (
        request.verbose_tool_use === false &&
        events.some(
          ({ kind }) => kind === 'tool_call' || kind === 'tool_result',
        )
      ) {
        timelineState = {
          ...timelineState,
          nodes: timelineState.nodes.map((node) =>
            node.kind === 'tool' && node.content !== undefined
              ? { ...node, description: undefined, content: undefined }
              : node,
          ),
        }
      }
      onState(timelineState)
    },
  })
}
