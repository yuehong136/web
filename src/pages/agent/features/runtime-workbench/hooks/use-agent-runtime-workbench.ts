import { clearRuntimeAwaitingInputs } from '../wait-messages'
import { agentRunErrorKey } from '../../../runtime-errors'
import { useRuntimeSummary } from './use-runtime-summary'
import { useCallback, useLayoutEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  useCreateAgentSession,
  useFetchAgent,
  useFetchAgentSessions,
} from '@/hooks/use-agent-request'
import { resolveLocalizedText } from '@/lib/agent'
import { toast } from '@/lib/toast'
import { BeginId } from '../../../constant'
import { useCacheChatLog } from '../../../hooks/use-cache-chat-log'
import {
  useGetBeginNodeDataInputs,
  useIsTaskMode,
} from '../../../hooks/use-get-begin-query'
import { useNodeLoading } from '../../../hooks/use-node-loading'
import { useSaveGraph } from '../../../hooks/use-save-graph'
import { useStopMessage } from '../../../hooks/use-stop-message'
import useGraphStore from '../../../store'
import { buildBeginQueryWithObject } from '../../../utils'
import type { BeginQuery } from '../../../types'
import { useTaskRunOwner } from '../../../hooks/use-task-run-owner'
import { useAgentRuntimeRequest } from './use-agent-runtime-request'
import {
  AgentRuntimeStatus,
  RuntimeWorkbenchView,
  type AgentRuntimeController,
  type RuntimeAttachment,
} from '../types'
import {
  buildRuntimeInputObject,
  buildRuntimeSummary,
  formatRuntimeInputSummary,
  type NormalizedRuntimeEvent,
} from '../utils'
import { createRuntimeEventReducer } from '../runtime-events'
import {
  useRuntimeMessageCount,
  useRuntimeTranscript,
} from '../runtime-transcript'
import { createLocalRuntimeMessageId } from '../runtime-stream'
import { stopRuntimeRun } from '../runtime-lifecycle'
import {
  buildA2UIActionInput,
  type AgentXCardActionPayload,
} from '../../../x-card'
interface UseAgentRuntimeWorkbenchOptions {
  canvasId?: string
  currentView: RuntimeWorkbenchView
  onViewChange: (view: RuntimeWorkbenchView) => void
  onSummaryChange?: (summary: ReturnType<typeof buildRuntimeSummary>) => void
}
export function useAgentRuntimeWorkbench({
  canvasId,
  currentView,
  onViewChange,
  onSummaryChange,
}: UseAgentRuntimeWorkbenchOptions): AgentRuntimeController {
  const { t } = useTranslation()
  const getNode = useGraphStore((state) => state.getNode)
  const updateNodeForm = useGraphStore((state) => state.updateNodeForm)
  const beginInputs = useGetBeginNodeDataInputs()
  const isTaskMode = useIsTaskMode()
  const { agent } = useFetchAgent(canvasId)
  const sessionsQuery = useFetchAgentSessions(canvasId)
  const { createAgentSession } = useCreateAgentSession(canvasId || '')
  const { saveGraph, loading: saving } = useSaveGraph(canvasId, false)
  const { stopMessage } = useStopMessage()
  const {
    addEventList,
    clearEventList,
    currentEventListWithoutMessageById,
    currentMessageId,
    latestTaskId,
    setLatestTaskId,
    setCurrentMessageId,
  } = useCacheChatLog(canvasId)
  // Messages live outside React state: a streamed chunk renders its own row
  // and leaves the canvas this hook belongs to alone.
  const transcript = useRuntimeTranscript(canvasId)
  const messageCount = useRuntimeMessageCount(transcript.rows)
  const [events] = useState(createRuntimeEventReducer)
  const [status, setStatus] = useState<AgentRuntimeStatus>(
    AgentRuntimeStatus.IDLE,
  )
  const [lastRunAt, setLastRunAt] = useState<number>()
  const [lastError, setLastError] = useState<string>()
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [viewingSessionId, setViewingSessionId] = useState<string>()

  const owner = useTaskRunOwner(canvasId)
  const logEvents = useMemo(() => {
    if (!currentMessageId) {
      return []
    }
    return currentEventListWithoutMessageById(currentMessageId)
  }, [currentEventListWithoutMessageById, currentMessageId])

  const {
    startButNotFinishedNodeIds,
    successNodeIds,
    errorNodeIds,
    nodeElapsedMap,
  } = useNodeLoading({
    currentEventListWithoutMessageById,
    currentMessageId,
  })
  const lastNodeId =
    startButNotFinishedNodeIds[startButNotFinishedNodeIds.length - 1]

  const clearRuntimeState = useCallback(
    (nextSessionId?: string | null) => {
      owner.reset()
      events.reset()
      transcript.setMessages([])
      setSessionId(nextSessionId ?? null)
      clearEventList()
      setCurrentMessageId('')
      setLastError(undefined)
      setStatus(AgentRuntimeStatus.IDLE)
    },
    [clearEventList, events, owner, setCurrentMessageId, transcript],
  )

  const resolveCanvasTitle = useMemo(() => {
    return resolveLocalizedText(agent?.title, t('agent.unnamedAsset'))
  }, [agent?.title, t])

  const sessionName = useMemo(() => {
    if (!sessionId) {
      return undefined
    }

    return sessionsQuery.data.sessions.find(
      (session) => session.id === sessionId,
    )?.name
  }, [sessionId, sessionsQuery.data.sessions])

  const saveCurrentGraph = useCallback(async () => {
    if (!canvasId) {
      toast.error(t('agent.runtimePanel.controller.missingCanvasForSave'))
      return false
    }

    const saved = await saveGraph(resolveCanvasTitle)

    if (!saved) {
      toast.error(t('agent.runtimePanel.controller.saveFailed'))
      return false
    }

    return true
  }, [canvasId, resolveCanvasTitle, saveGraph, t])

  const appendAssistantPlaceholder = useCallback(() => {
    const assistantId = createLocalRuntimeMessageId('assistant')
    transcript.setMessages((previous) => [
      ...previous,
      {
        id: assistantId,
        role: 'assistant',
        content: '',
        thinking: '',
        files: [],
        isStreaming: true,
      },
    ])

    return assistantId
  }, [transcript])

  const handleRuntimeEvent = useCallback(
    (assistantId: string, event: NormalizedRuntimeEvent) => {
      if (event.sessionId) setSessionId(event.sessionId)
      if (event.messageId) setCurrentMessageId(event.messageId)
      if (event.logEvent)
        addEventList([event.logEvent], event.logEvent.message_id)

      // The author of a draft run sees the backend's own error text.
      const step = events.reduce(assistantId, event)
      if (step.failure) {
        setLastError(step.failure)
        setStatus(AgentRuntimeStatus.ERROR)
      }
      if (step.change)
        transcript.updateMessage(assistantId, step.change, {
          defer: step.streamed,
        })
    },
    [addEventList, events, setCurrentMessageId, transcript],
  )

  const runRequest = useAgentRuntimeRequest({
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
    refetchSessions: sessionsQuery.refetch,
  })

  const handleRun = useCallback(
    async (values: BeginQuery[]) => {
      const beginNode = getNode(BeginId)
      const currentInputs = beginNode?.data?.form?.inputs || {}
      const nextInputs = buildBeginQueryWithObject(currentInputs, values)

      clearRuntimeState(sessionId)
      updateNodeForm(BeginId, nextInputs, ['inputs'])

      if (isTaskMode) {
        await runRequest({
          content: '',
          runtimeInputs: nextInputs,
          appendUserMessage: false,
          skipSave: false,
        })
        return
      }

      setStatus(AgentRuntimeStatus.PREPARING)
      const saved = await saveCurrentGraph()
      if (!saved) {
        setStatus(AgentRuntimeStatus.ERROR)
        return
      }

      setStatus(AgentRuntimeStatus.IDLE)
      onViewChange(RuntimeWorkbenchView.CONVERSATION)
      toast.success(t('agent.runtimePanel.controller.inputsSynced'))
    },
    [
      clearRuntimeState,
      getNode,
      isTaskMode,
      onViewChange,
      runRequest,
      saveCurrentGraph,
      sessionId,
      t,
      updateNodeForm,
    ],
  )

  const handleSendMessage = useCallback(
    async ({
      content = '',
      files = [],
    }: {
      content?: string
      files?: RuntimeAttachment[]
    }) => {
      if (!content.trim() && files.length === 0) {
        return
      }

      await runRequest({
        content: content.trim(),
        files,
        runtimeInputs: buildRuntimeInputObject(beginInputs),
        appendUserMessage: true,
      })
    },
    [beginInputs, runRequest],
  )

  const handleSubmitAwaitingInputs = useCallback(
    async (messageId: string, values: BeginQuery[]) => {
      transcript.setMessages((previous) =>
        clearRuntimeAwaitingInputs(previous, messageId),
      )

      await runRequest({
        content: '',
        runtimeInputs: buildRuntimeInputObject(values),
        appendUserMessage: true,
        userMessageContent: formatRuntimeInputSummary(values),
      })
    },
    [runRequest, transcript],
  )

  const handleXCardAction = useCallback(
    async (payload: AgentXCardActionPayload) => {
      if (status === AgentRuntimeStatus.RUNNING) {
        return
      }

      const actionInput = buildA2UIActionInput(payload)

      await runRequest({
        content: actionInput.query,
        runtimeInputs: buildRuntimeInputObject(beginInputs),
        a2ui: actionInput.a2ui,
        metadata: actionInput.metadata,
        appendUserMessage: true,
        userMessageContent: actionInput.query,
        skipSave: true,
      })
    },
    [beginInputs, runRequest, status],
  )

  const handleStop = useCallback(async () => {
    const attempt = owner.requestStop()
    if (!attempt) return
    setStatus(AgentRuntimeStatus.STOPPED)
    setLastError(t('agent.runtime.listeningStopped'))
    transcript.setMessages((previous) =>
      previous.map((message) =>
        message.isStreaming ? { ...message, isStreaming: false } : message,
      ),
    )
    try {
      await stopRuntimeRun(attempt.controller, attempt.taskId, stopMessage)
      if (attempt.taskId && owner.owns(attempt))
        setLastError(t('agent.runtime.cancelRequested'))
    } catch {
      if (!owner.owns(attempt)) return
      const message = t('agent.runtime.cancelRequestFailed')
      setLastError(message)
      toast.error(message)
    }
  }, [owner, stopMessage, t, transcript])

  const handleReset = useCallback(() => {
    clearRuntimeState(sessionId)
  }, [clearRuntimeState, sessionId])

  const handleCreateSession = useCallback(
    async (name?: string) => {
      if (!canvasId) {
        toast.error(t('agent.runtimePanel.controller.missingCanvasForSession'))
        return
      }

      try {
        const session = await createAgentSession({
          name: name || t('agent.runtime.newSession'),
          mode: 'draft',
        })
        clearRuntimeState(session.id)
        setViewingSessionId(undefined)
        onViewChange(RuntimeWorkbenchView.CONVERSATION)
        toast.success(t('agent.runtime.sessionCreated'))
      } catch (error) {
        toast.error(
          t(agentRunErrorKey(error, 'agent.runtime.createSessionFailed')),
        )
      }
    },
    [canvasId, clearRuntimeState, createAgentSession, onViewChange, t],
  )

  const handleSwitchViewingSession = useCallback((id: string | undefined) => {
    setViewingSessionId(id)
  }, [])

  const handleAdoptViewingSession = useCallback(() => {
    if (!viewingSessionId) {
      return
    }

    clearRuntimeState(viewingSessionId)
    setViewingSessionId(undefined)
    onViewChange(RuntimeWorkbenchView.CONVERSATION)
  }, [clearRuntimeState, onViewChange, viewingSessionId])

  const summary = useRuntimeSummary(
    {
      status,
      currentView,
      messageCount,
      hasLogs: logEvents.length > 0,
      sessionId: sessionId || undefined,
      sessionName,
      lastRunAt,
      lastMessageId: currentMessageId || undefined,
      lastTaskId: latestTaskId || undefined,
      lastError,
    },
    onSummaryChange,
  )

  const [previousCanvasId, setPreviousCanvasId] = useState(canvasId)
  if (previousCanvasId !== canvasId) {
    setPreviousCanvasId(canvasId)
    setSessionId(null)
    setViewingSessionId(undefined)
    setLastError(undefined)
    setStatus(AgentRuntimeStatus.IDLE)
  }
  useLayoutEffect(() => {
    events.reset()
  }, [canvasId, events])

  return {
    canvasId,
    beginInputs,
    isTaskMode,
    sessionId: sessionId || undefined,
    viewingSessionId,
    rows: transcript.rows,
    logEvents,
    summary,
    currentMessageId,
    latestTaskId,
    status,
    loading:
      status === AgentRuntimeStatus.RUNNING ||
      status === AgentRuntimeStatus.PREPARING,
    saving,
    hasMessages: messageCount > 0,
    hasLogs: logEvents.length > 0,
    lastNodeId,
    startButNotFinishedNodeIds,
    successNodeIds,
    errorNodeIds,
    nodeElapsedMap,
    lastError,
    handleRun,
    handleSendMessage,
    handleSubmitAwaitingInputs,
    handleXCardAction,
    handleStop,
    handleReset,
    handleCreateSession,
    handleSwitchViewingSession,
    handleAdoptViewingSession,
  }
}
