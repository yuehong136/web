import { useAuthStore } from '@/stores'
import { useCallback, type Dispatch, type SetStateAction } from 'react'
import { useTranslation } from 'react-i18next'
import { agentAPI } from '@/api/agent'
import { toast } from '@/lib/toast'
import { agentRunErrorKey } from '../../../runtime-errors'
import type { useTaskRunOwner } from '../../../hooks/use-task-run-owner'
import {
  AgentRuntimeStatus,
  RuntimeWorkbenchView,
  type RuntimeAttachment,
} from '../types'
import { normalizeRuntimeEvent, type NormalizedRuntimeEvent } from '../utils'
import type { RuntimeTranscript } from '../runtime-transcript'
import {
  consumeRuntimeStream,
  createLocalRuntimeMessageId,
} from '../runtime-stream'

interface RuntimeRequest {
  content?: string
  files?: RuntimeAttachment[]
  runtimeInputs: Record<string, unknown>
  a2ui?: Array<Record<string, unknown>>
  metadata?: Record<string, unknown>
  appendUserMessage: boolean
  userMessageContent?: string
  skipSave?: boolean
}
interface Options {
  canvasId?: string
  sessionId: string | null
  owner: ReturnType<typeof useTaskRunOwner>
  saveCurrentGraph: () => Promise<boolean>
  appendAssistantPlaceholder: () => string
  handleRuntimeEvent: (id: string, event: NormalizedRuntimeEvent) => void
  transcript: RuntimeTranscript
  setStatus: Dispatch<SetStateAction<AgentRuntimeStatus>>
  setLastRunAt: Dispatch<SetStateAction<number | undefined>>
  setLastError: Dispatch<SetStateAction<string | undefined>>
  setLatestTaskId: Dispatch<SetStateAction<string>>
  onViewChange: (view: RuntimeWorkbenchView) => void
  refetchSessions: () => unknown
}

export function useAgentRuntimeRequest({
  canvasId,
  sessionId,
  owner,
  saveCurrentGraph,
  appendAssistantPlaceholder,
  handleRuntimeEvent,
  transcript,
  setStatus,
  setLastRunAt,
  setLastError,
  setLatestTaskId,
  onViewChange,
  refetchSessions,
}: Options) {
  const { t } = useTranslation()
  return useCallback(
    async ({
      content = '',
      files = [],
      runtimeInputs,
      a2ui,
      metadata,
      appendUserMessage,
      userMessageContent,
      skipSave = false,
    }: RuntimeRequest) => {
      if (!canvasId) {
        toast.error(t('agent.runtime.runFailed'))
        return
      }
      const authorId = useAuthStore.getState().user?.id
      const attempt = owner.begin()
      // A new request has no task ID until its own SSE advertises one.
      setLatestTaskId('')
      setLastError(undefined)
      const isActive = () =>
        owner.owns(attempt) && !attempt.controller.signal.aborted
      try {
        if (!skipSave) {
          setStatus(AgentRuntimeStatus.PREPARING)
          const saved = await saveCurrentGraph()
          if (!isActive()) return
          if (!saved) {
            setStatus(AgentRuntimeStatus.ERROR)
            return
          }
        }
        if (appendUserMessage)
          transcript.setMessages((previous) => [
            ...previous,
            {
              id: createLocalRuntimeMessageId('user'),
              role: 'user',
              authorId,
              content: userMessageContent || content.trim(),
              files,
            },
          ])
        const assistantId = appendAssistantPlaceholder()
        attempt.assistantId = assistantId
        onViewChange(RuntimeWorkbenchView.CONVERSATION)
        setLastRunAt(Date.now())
        setStatus(AgentRuntimeStatus.RUNNING)
        const response = await agentAPI.runAgent(
          {
            id: canvasId,
            query: content,
            mode: 'draft',
            session_id: sessionId,
            files,
            inputs: runtimeInputs,
            a2ui,
            metadata,
          },
          { signal: attempt.controller.signal },
        )
        if (!isActive()) {
          await response.body?.cancel()
          return
        }
        let waitingForInput = false
        await consumeRuntimeStream(response, (raw) => {
          if (!isActive()) return
          const event = normalizeRuntimeEvent(raw)
          waitingForInput ||= event.event === 'user_inputs'
          if (event.taskId) {
            attempt.taskId = event.taskId
            setLatestTaskId(event.taskId)
          }
          handleRuntimeEvent(assistantId, event)
        })
        if (!isActive()) return
        const settledStatus = waitingForInput
          ? AgentRuntimeStatus.WAITING_INPUT
          : AgentRuntimeStatus.SUCCESS
        setStatus((current) =>
          current === AgentRuntimeStatus.ERROR ? current : settledStatus,
        )
        transcript.updateMessage(assistantId, (message) => ({
          ...message,
          isStreaming: false,
        }))
        void refetchSessions()
      } catch (error) {
        // Explicit stop already owns local feedback; obsolete requests own nothing.
        if (!isActive()) return
        const message = t(agentRunErrorKey(error))
        setLastError(message)
        setStatus(AgentRuntimeStatus.ERROR)
        if (attempt.assistantId)
          transcript.updateMessage(attempt.assistantId, (row) => ({
            ...row,
            content: row.content,
            error: message,
            isStreaming: false,
          }))
        toast.error(message)
        void refetchSessions()
      } finally {
        owner.finish(attempt)
      }
    },
    [
      appendAssistantPlaceholder,
      canvasId,
      handleRuntimeEvent,
      onViewChange,
      owner,
      refetchSessions,
      saveCurrentGraph,
      sessionId,
      setLastError,
      setLastRunAt,
      setLatestTaskId,
      setStatus,
      t,
      transcript,
    ],
  )
}
