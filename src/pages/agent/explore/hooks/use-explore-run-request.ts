import { useAuthStore } from '@/stores'
import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { agentAPI } from '@/api/agent'
import { isAbortError } from '@/api/request-abort'
import { toast } from '@/lib/toast'
import type {
  AgentFlow,
  AgentSession,
  CreateAgentSessionInput,
} from '@/types/agent'
import { agentRunErrorKey } from '../../runtime-errors'
import { prepareRunSpeech } from '../../features/runtime-workbench/auto-play'
import type { RuntimeTranscript } from '../../features/runtime-workbench/runtime-transcript'
import {
  AgentRuntimeStatus,
  type RuntimeMessage,
} from '../../features/runtime-workbench/types'
import {
  consumeRuntimeRun,
  createLocalRuntimeMessageId,
} from '../../features/runtime-workbench/runtime-stream'
import type {
  ExploreRequestOwner,
  ExploreRunRequest,
  ExploreSendRequest,
  ExploreSessionView,
} from '../types'
import { buildExploreSessionName } from '../utils'
import type { useExploreRequestOwner } from './use-explore-request-owner'
import type { useExploreRuntimeEvents } from './use-explore-runtime-events'

export function useExploreRunRequest({
  owner,
  canSend,
  transcript,
  seedHistory,
  createAgentSession,
  onSessionReady,
  updateRequest,
  handleRuntimeEvent,
  resetRuntimeEventState,
  refetchSession,
  onAccepted,
  source,
}: {
  owner: ReturnType<typeof useExploreRequestOwner>
  canSend: boolean
  /** The flow this selection runs, as far as the page knows it. */
  source: AgentFlow | undefined
  /** The selected session's own messages; a run keeps writing to the one it began in. */
  transcript: RuntimeTranscript
  /** The stored history, for the first message this page adds to it. */
  seedHistory: (messages: RuntimeMessage[]) => RuntimeMessage[]
  createAgentSession: (input: CreateAgentSessionInput) => Promise<AgentSession>
  onSessionReady: (sessionId: string) => void
  /** The composer draft of a run that took ownership; its owner clears it. */
  onAccepted?: (draft: ExploreSendRequest) => void
  updateRequest: (
    request: ExploreRequestOwner,
    updater: (view: ExploreSessionView) => ExploreSessionView,
  ) => void
  handleRuntimeEvent: ReturnType<
    typeof useExploreRuntimeEvents
  >['handleRuntimeEvent']
  resetRuntimeEventState: () => void
  refetchSession: (canvasId: string, sessionId: string) => void
}) {
  const { t } = useTranslation()
  return useCallback(
    async (input: ExploreRunRequest) => {
      if (!canSend) return
      const authorId = useAuthStore.getState().user?.id
      const request = owner.begin()
      if (!request) return
      const readAnswer = prepareRunSpeech(source?.dsl?.graph?.nodes)
      // A promoted selection keeps this thread; any other selection ends the
      // request, and nothing more is written.
      const thread = transcript
      // 占有成功即接纳：提交的草稿交回所有者清除，之后的失败也不再回填
      if (input.draft) onAccepted?.(input.draft)
      const { content = '', files = [] } = input
      updateRequest(request, (view) => ({
        ...view,
        status: AgentRuntimeStatus.RUNNING,
        lastError: undefined,
      }))
      resetRuntimeEventState()

      try {
        if (!request.sessionId) {
          try {
            const session = await createAgentSession({
              name: buildExploreSessionName(content),
              mode: request.selection.mode ?? 'draft',
            })
            if (!session.id) throw new Error('Missing session ID')
            if (!owner.rememberCreated(request, session.id)) return
            onSessionReady(session.id)
          } catch (error) {
            if (!owner.owns(request) || request.controller.signal.aborted)
              return
            const message = t(
              agentRunErrorKey(error, 'agent.runtime.createSessionFailed'),
            )
            updateRequest(request, (view) => ({
              ...view,
              status: AgentRuntimeStatus.ERROR,
              lastError: message,
            }))
            toast.error(message)
            return
          }
        }
        if (!owner.owns(request) || request.controller.signal.aborted) return
        const assistantId = createLocalRuntimeMessageId('assistant')
        request.assistantId = assistantId
        thread.setMessages((previous) => [
          ...seedHistory(previous),
          ...(input.appendUserMessage
            ? [
                {
                  id: createLocalRuntimeMessageId('user'),
                  role: 'user' as const,
                  authorId,
                  content: input.userMessageContent || content.trim(),
                  answers: input.answers,
                  files,
                },
              ]
            : []),
          {
            id: assistantId,
            role: 'assistant',
            content: '',
            thinking: '',
            files: [],
            isStreaming: true,
          },
        ])
        updateRequest(request, (view) => ({ ...view, hasLocalMessages: true }))
        const response = await agentAPI.runAgentSession(
          {
            id: request.selection.canvasId,
            query: content,
            session_id: request.sessionId,
            files,
            inputs: input.runtimeInputs,
            a2ui: input.a2ui,
            metadata: input.metadata,
          },
          { signal: request.controller.signal },
        )
        if (!owner.owns(request) || request.controller.signal.aborted) {
          await response.body?.cancel()
          return
        }
        const isActive = () =>
          owner.active.current === request &&
          owner.owns(request) &&
          !request.controller.signal.aborted
        const status = await consumeRuntimeRun(response, {
          isActive,
          sessionId: request.sessionId,
          signal: request.controller.signal,
          onEvent: (event) => handleRuntimeEvent(thread, assistantId, event),
        })
        if (!isActive()) return
        const notice =
          status === AgentRuntimeStatus.INTERRUPTED
            ? t('agent.runtimePanel.progress.unconfirmed')
            : undefined
        thread.updateMessage(assistantId, (message) => ({
          ...message,
          ...(notice ? { error: notice, interrupted: true } : {}),
          isStreaming: false,
        }))
        readAnswer(
          status,
          thread.getMessages().find(({ id }) => id === assistantId),
        )
        updateRequest(request, (view) => ({
          ...view,
          status,
          lastError:
            status === AgentRuntimeStatus.STOPPED
              ? t('agent.runtime.stopped')
              : (notice ?? view.lastError),
        }))
        refetchSession(request.selection.canvasId, request.sessionId)
      } catch (error) {
        if (!owner.owns(request)) return
        const stopped = request.controller.signal.aborted || isAbortError(error)
        const message = t(
          stopped ? 'agent.runtime.listeningStopped' : agentRunErrorKey(error),
        )
        if (request.assistantId)
          thread.updateMessage(request.assistantId, (row) => ({
            ...row,
            error: stopped ? undefined : message,
            isStreaming: false,
          }))
        updateRequest(request, (view) => ({
          ...view,
          status: stopped
            ? AgentRuntimeStatus.STOPPED
            : AgentRuntimeStatus.ERROR,
          lastError: stopped ? view.lastError || message : message,
        }))
        if (!stopped) toast.error(message)
      } finally {
        owner.finish(request)
      }
    },
    [
      canSend,
      createAgentSession,
      handleRuntimeEvent,
      onAccepted,
      onSessionReady,
      owner,
      refetchSession,
      resetRuntimeEventState,
      seedHistory,
      source,
      t,
      transcript,
      updateRequest,
    ],
  )
}
