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
import type { NormalizedRuntimeEvent } from '../utils'
import type { BeginQuery } from '../../../types'
import type { RuntimeTranscript } from '../runtime-transcript'
import { prepareRunSpeech } from '../auto-play'
import useGraphStore from '../../../store'
import {
  consumeRuntimeRun,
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
  /** The form this turn sends back to a paused run. */
  answers?: BeginQuery[]
  skipSave?: boolean
  onAccepted?: () => void
}
interface Options {
  canvasId?: string
  sessionId: string | null
  owner: ReturnType<typeof useTaskRunOwner>
  saveCurrentGraph: () => Promise<boolean>
  appendAssistantPlaceholder: () => string
  handleRuntimeEvent: (id: string, event: NormalizedRuntimeEvent) => boolean
  transcript: RuntimeTranscript
  setStatus: Dispatch<SetStateAction<AgentRuntimeStatus>>
  setLastRunAt: Dispatch<SetStateAction<number | undefined>>
  setLastError: Dispatch<SetStateAction<string | undefined>>
  clearEventList: () => void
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
  clearEventList,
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
      answers,
      skipSave = false,
      onAccepted,
    }: RuntimeRequest) => {
      if (owner.current.current?.active) return
      if (!canvasId) {
        toast.error(t('agent.runtime.runFailed'))
        return
      }
      const authorId = useAuthStore.getState().user?.id
      const attempt = owner.begin()
      const readAnswer = prepareRunSpeech(useGraphStore.getState().nodes)
      // A new run has neither a task ID nor a timeline until its own events
      // arrive. Older answers keep their own embedded trace.
      clearEventList()
      setLastRunAt(undefined)
      setLastError(undefined)
      const isActive = () =>
        owner.owns(attempt) && !attempt.controller.signal.aborted
      try {
        if (!skipSave) {
          setStatus(AgentRuntimeStatus.PREPARING)
          const saved = await saveCurrentGraph()
          if (!isActive()) return
          if (!saved) {
            setLastError(t('agent.runtimePanel.controller.saveFailed'))
            setStatus(AgentRuntimeStatus.ERROR)
            return
          }
        }
        onAccepted?.()
        if (appendUserMessage)
          transcript.setMessages((previous) => [
            ...previous,
            {
              id: createLocalRuntimeMessageId('user'),
              role: 'user',
              authorId,
              content: userMessageContent || content.trim(),
              answers,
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
        const status = await consumeRuntimeRun(response, {
          isActive,
          sessionId,
          signal: attempt.controller.signal,
          onEvent: (event) => {
            if (event.taskId) {
              attempt.taskId = event.taskId
              setLatestTaskId(event.taskId)
            }
            return handleRuntimeEvent(assistantId, event)
          },
        })
        if (!isActive()) return
        const notice =
          status === AgentRuntimeStatus.INTERRUPTED
            ? t('agent.runtimePanel.progress.unconfirmed')
            : undefined
        if (notice) setLastError(notice)
        if (status === AgentRuntimeStatus.STOPPED)
          setLastError(t('agent.runtime.stopped'))
        setStatus(status)
        transcript.updateMessage(assistantId, (message) => ({
          ...message,
          ...(notice ? { error: notice, interrupted: true } : {}),
          isStreaming: false,
        }))
        readAnswer(
          status,
          transcript.getMessages().find(({ id }) => id === assistantId),
        )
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
      clearEventList,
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
