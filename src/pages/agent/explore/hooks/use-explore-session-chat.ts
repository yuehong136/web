import {
  clearRuntimeAwaitingInputs,
  splitRuntimeMessages,
} from '../../features/runtime-workbench/wait-messages'
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { useAuthStore } from '@/stores/auth'
import { useTranslation } from 'react-i18next'
import { useQueryClient } from '@tanstack/react-query'
import {
  useCancelConversation,
  useCreateAgentSession,
  useFetchAgent,
  useFetchAgentSession,
} from '@/hooks/use-agent-request'
import { agentQueryKeys } from '@/hooks/use-agent-query'
import type { BeginQuery } from '../../types'
import {
  AgentRuntimeStatus,
  type RuntimeMessage,
} from '../../features/runtime-workbench/types'
import {
  buildRuntimeInputObject,
  formatRuntimeInputSummary,
} from '../../features/runtime-workbench/utils'
import {
  createRuntimeRows,
  createRuntimeTranscript,
} from '../../features/runtime-workbench/runtime-transcript'
import {
  buildA2UIActionInput,
  type AgentXCardActionPayload,
} from '../../x-card'
import {
  getBeginInputsFromAgent,
  isExploreTaskMode,
  mapSessionMessagesToRuntimeMessages,
} from '../utils'
import type {
  ExploreRequestOwner,
  ExploreSelection,
  ExploreSendRequest,
  ExploreSessionView,
} from '../types'
import { useExploreRuntimeEvents } from './use-explore-runtime-events'
import { useExploreRequestOwner } from './use-explore-request-owner'
import { useExploreRunRequest } from './use-explore-run-request'
import { toast } from '@/lib/toast'
import { sessionOutcome } from '../../adapters/session'
import type { AgentRunMode } from '@/types/agent'
import { useExploreRunSource } from './use-explore-run-source'
import { agentRunErrorKey } from '../../runtime-errors'

const NO_MESSAGES: RuntimeMessage[] = []

function initialView(selection: ExploreSelection): ExploreSessionView {
  return {
    selection,
    transcript: createRuntimeTranscript(),
    status: AgentRuntimeStatus.IDLE,
    hasLocalMessages: false,
    parameterDialogOpen: false,
    submittedBeginInputs: null,
    pendingRequest: null,
  }
}

export function useExploreSessionChat({
  canvasId,
  sessionId,
  isNew,
  selectionRevision = 0,
  newSessionMode = 'draft',
  onSessionReady,
  onSendAccepted,
}: {
  canvasId: string
  sessionId: string
  isNew: boolean
  selectionRevision?: number
  newSessionMode?: AgentRunMode
  onSessionReady: (sessionId: string) => void
  /** A composer draft was accepted for a run (directly or after Begin inputs). */
  onSendAccepted?: (draft: ExploreSendRequest) => void
}) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const actor = useAuthStore((state) => state.user?.id)
  const agentQuery = useFetchAgent(canvasId)
  const sessionQuery = useFetchAgentSession(canvasId, isNew ? '' : sessionId)
  const { createAgentSession } = useCreateAgentSession(canvasId)
  const { cancelConversation } = useCancelConversation()
  const selection = useMemo(
    () => ({
      actor,
      canvasId,
      sessionId,
      isNew,
      revision: selectionRevision,
      mode: newSessionMode,
    }),
    [actor, canvasId, sessionId, isNew, selectionRevision, newSessionMode],
  )
  const [view, setView] = useState(() => initialView(selection))
  const onSelectionChange = useCallback(
    (next: ExploreSelection, promoted: boolean) => {
      setView((previous) =>
        promoted ? { ...previous, selection: next } : initialView(next),
      )
    },
    [],
  )
  const owner = useExploreRequestOwner(selection, onSelectionChange)
  const { owns } = owner
  // Until the new selection is taken over, an empty view of it is shown.
  const unselected = useMemo(() => initialView(selection), [selection])
  const visible =
    view.selection === selection || owner.isPromotion(selection)
      ? view
      : unselected
  const { transcript } = visible
  useEffect(() => () => transcript.dispose(), [transcript])
  const hasHistory = !isNew && sessionQuery.data?.id === sessionId
  const outcome = useMemo(
    () => (hasHistory ? sessionOutcome(sessionQuery.data) : undefined),
    [hasHistory, sessionQuery.data],
  )
  const historyStatus = outcome?.status
  const historyFailure =
    historyStatus === 'error' ? t('agent.runtime.runFailed') : undefined
  const needsHistory = Boolean(!isNew && sessionId && !visible.hasLocalMessages)
  const runSource = useExploreRunSource(
    canvasId,
    agentQuery.data,
    hasHistory ? sessionQuery.data : undefined,
    isNew && newSessionMode === 'published',
  )
  const needsDraftSource = isNew && newSessionMode === 'draft'
  const draftSourceUnavailable = needsDraftSource && !agentQuery.data
  const sourceFailure =
    runSource.error ?? (draftSourceUnavailable ? agentQuery.error : null)
  const sessionError =
    (needsHistory && sessionQuery.isError) || Boolean(sourceFailure)
  const loadingSession =
    !sessionError &&
    ((needsHistory && (sessionQuery.isLoading || !hasHistory)) ||
      runSource.loading ||
      draftSourceUnavailable)
  const canSend = Boolean(
    canvasId && (isNew || sessionId) && !sessionError && !loadingSession,
  )
  // A stored session is shown from the query until this page adds to it.
  const history = useMemo(
    () =>
      hasHistory
        ? mapSessionMessagesToRuntimeMessages(sessionQuery.data, historyFailure)
        : NO_MESSAGES,
    [hasHistory, historyFailure, sessionQuery.data],
  )
  const historyRows = useMemo(
    () => createRuntimeRows(splitRuntimeMessages(history)),
    [history],
  )
  const rows =
    !visible.hasLocalMessages && hasHistory ? historyRows : transcript.rows
  const historyRef = useRef(history)
  useLayoutEffect(() => {
    historyRef.current = history
  })
  /** The first message this page adds starts from the stored history. */
  const seedHistory = useCallback(
    (messages: RuntimeMessage[]) =>
      messages.length ? messages : historyRef.current,
    [],
  )
  const beginInputs = useMemo(
    () => getBeginInputsFromAgent(runSource.source),
    [runSource.source],
  )
  const isTaskMode = useMemo(
    () => isExploreTaskMode(runSource.source),
    [runSource.source],
  )

  const showHistoryFailure = useCallback(
    (previous: ExploreSessionView): ExploreSessionView =>
      previous.hasLocalMessages || !historyFailure
        ? previous
        : {
            ...previous,
            status: AgentRuntimeStatus.ERROR,
            lastError: historyFailure,
          },
    [historyFailure],
  )

  const updateRequest = useCallback(
    (
      request: ExploreRequestOwner,
      updater: (value: ExploreSessionView) => ExploreSessionView,
    ) => {
      if (!owns(request)) return
      setView((previous) => {
        // URL promotion can rebase queued updates from the same request.
        // The owner check also rejects obsolete A -> B -> A generations.
        if (!owns(request)) return previous
        const next = updater(showHistoryFailure(previous))
        // An update that changes nothing (the same message id with every
        // chunk) must not render the page.
        return next === previous && previous.selection === request.selection
          ? previous
          : { ...next, selection: request.selection }
      })
    },
    [owns, showHistoryFailure],
  )
  const updateCurrentRequest = useCallback(
    (updater: (value: ExploreSessionView) => ExploreSessionView) => {
      const request = owner.active.current
      if (request) updateRequest(request, updater)
    },
    [owner.active, updateRequest],
  )
  const setCurrentMessageId = useCallback(
    (id: string | undefined) =>
      updateCurrentRequest((previous) =>
        previous.currentMessageId === id
          ? previous
          : { ...previous, currentMessageId: id },
      ),
    [updateCurrentRequest],
  )
  const setLatestTaskId = useCallback(
    (id: string | undefined) =>
      updateCurrentRequest((previous) =>
        previous.latestTaskId === id
          ? previous
          : { ...previous, latestTaskId: id },
      ),
    [updateCurrentRequest],
  )
  const setLastError = useCallback(
    (error: string | undefined) =>
      updateCurrentRequest((previous) => ({ ...previous, lastError: error })),
    [updateCurrentRequest],
  )
  const setStatus = useCallback(
    (status: AgentRuntimeStatus) =>
      updateCurrentRequest((previous) => ({ ...previous, status })),
    [updateCurrentRequest],
  )
  const { handleRuntimeEvent, resetRuntimeEventState } =
    useExploreRuntimeEvents({
      setCurrentMessageId,
      setLatestTaskId,
      setLastError,
      setStatus,
    })
  const refetchSession = useCallback(
    (id: string, activeSessionId: string) => {
      void queryClient.invalidateQueries({
        queryKey: agentQueryKeys.session(id, activeSessionId),
      })
      // Session cards derive their outcome from the list's own saved snapshot.
      void queryClient.invalidateQueries({
        queryKey: agentQueryKeys.sessionsByCanvas(id),
      })
    },
    [queryClient],
  )
  const runRequest = useExploreRunRequest({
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
    onAccepted: onSendAccepted,
    source: runSource.source,
  })

  const updateSelection = useCallback(
    (updater: (value: ExploreSessionView) => ExploreSessionView) => {
      setView((previous) =>
        previous.selection === selection
          ? updater(showHistoryFailure(previous))
          : previous,
      )
    },
    [selection, showHistoryFailure],
  )
  const setParameterDialogOpen = useCallback(
    (open: boolean) => {
      updateSelection((previous) => ({
        ...previous,
        parameterDialogOpen: open,
      }))
    },
    [updateSelection],
  )
  const submitSendRequest = useCallback(
    async (request: ExploreSendRequest, values: BeginQuery[] | null) => {
      const content = request.content?.trim() || ''
      const files = request.files || []
      if (!isTaskMode && !content && !files.length) return
      await runRequest({
        content,
        files,
        runtimeInputs: buildRuntimeInputObject(values || beginInputs),
        appendUserMessage: Boolean(content || files.length),
        draft: request,
      })
    },
    [beginInputs, isTaskMode, runRequest],
  )
  const handleSendMessage = useCallback(
    async (request: ExploreSendRequest) => {
      if (!canSend || owner.active.current) return
      if (beginInputs.length && visible.submittedBeginInputs === null) {
        updateSelection((previous) => ({
          ...previous,
          pendingRequest: request,
          parameterDialogOpen: true,
        }))
        return
      }
      await submitSendRequest(request, visible.submittedBeginInputs)
    },
    [
      beginInputs.length,
      canSend,
      owner.active,
      submitSendRequest,
      updateSelection,
      visible.submittedBeginInputs,
    ],
  )
  const handleParametersOk = useCallback(
    async (values: BeginQuery[]) => {
      if (!canSend || owner.active.current) return
      updateSelection((previous) => ({
        ...previous,
        submittedBeginInputs: values,
        parameterDialogOpen: false,
        pendingRequest: null,
      }))
      await submitSendRequest(visible.pendingRequest || { content: '' }, values)
    },
    [
      canSend,
      owner.active,
      submitSendRequest,
      updateSelection,
      visible.pendingRequest,
    ],
  )
  const handleSubmitAwaitingInputs = useCallback(
    async (messageId: string, values: BeginQuery[]) => {
      if (!canSend || owner.active.current) return
      transcript.setMessages((previous) =>
        clearRuntimeAwaitingInputs(seedHistory(previous), messageId),
      )
      await runRequest({
        content: '',
        runtimeInputs: buildRuntimeInputObject(values),
        appendUserMessage: true,
        userMessageContent: formatRuntimeInputSummary(values),
        answers: values,
      })
    },
    [canSend, owner.active, runRequest, seedHistory, transcript],
  )
  const handleXCardAction = useCallback(
    async (payload: AgentXCardActionPayload) => {
      if (!canSend || owner.active.current) return
      const input = buildA2UIActionInput(payload)
      await runRequest({
        content: input.query,
        runtimeInputs: buildRuntimeInputObject(
          visible.submittedBeginInputs || beginInputs,
        ),
        a2ui: input.a2ui,
        metadata: input.metadata,
        appendUserMessage: true,
        userMessageContent: input.query,
      })
    },
    [
      beginInputs,
      canSend,
      owner.active,
      runRequest,
      visible.submittedBeginInputs,
    ],
  )
  const handleStop = useCallback(async () => {
    const request = owner.active.current
    if (!request || !owner.owns(request)) return
    const taskId = visible.latestTaskId
    const message = t('agent.runtime.listeningStopped')
    if (request.assistantId)
      transcript.updateMessage(request.assistantId, (row) => ({
        ...row,
        isStreaming: false,
        locallyStopped: true,
      }))
    updateRequest(request, (previous) => ({
      ...previous,
      status: AgentRuntimeStatus.STOPPED,
      lastError: message,
    }))
    request.controller.abort()
    owner.finish(request)
    if (taskId) {
      try {
        await cancelConversation(taskId)
        updateRequest(request, (previous) => ({
          ...previous,
          lastError: t('agent.runtime.cancelRequested'),
        }))
      } catch {
        if (!owner.owns(request)) return
        const message = t('agent.runtime.cancelRequestFailed')
        updateRequest(request, (previous) => ({
          ...previous,
          lastError: message,
        }))
        toast.error(message)
      }
    }
  }, [
    cancelConversation,
    owner,
    t,
    transcript,
    updateRequest,
    visible.latestTaskId,
  ])

  let { status, lastError } = visible
  if (!visible.hasLocalMessages && status === AgentRuntimeStatus.IDLE) {
    if (historyFailure) {
      status = AgentRuntimeStatus.ERROR
      lastError = historyFailure
    } else if (historyStatus === 'stopped') {
      status = AgentRuntimeStatus.STOPPED
      lastError = t('agent.runtime.stopped')
    } else if (history.at(-1)?.awaitingInputs?.length) {
      status = AgentRuntimeStatus.WAITING_INPUT
    } else if (outcome?.recovered) {
      status = AgentRuntimeStatus.SUCCESS
    }
  }

  return {
    agent: agentQuery.data,
    session: hasHistory ? sessionQuery.data : undefined,
    sessionQuery,
    beginInputs,
    isTaskMode,
    /** The thread's rows; read through the transcript hooks. */
    rows,
    status,
    loading: visible.status === AgentRuntimeStatus.RUNNING,
    loadingSession,
    sessionError,
    sourceError: sourceFailure
      ? t(
          agentRunErrorKey(
            sourceFailure,
            draftSourceUnavailable
              ? 'agent.explore.loadFailedDescription'
              : 'agent.runtime.runFailed',
          ),
        )
      : undefined,
    retrySource: needsDraftSource ? agentQuery.refetch : runSource.retry,
    canSend,
    lastError,
    currentMessageId: visible.currentMessageId,
    latestTaskId: visible.latestTaskId,
    parameterDialogOpen: visible.parameterDialogOpen,
    setParameterDialogOpen,
    handleParametersOk,
    handleSendMessage,
    handleSubmitAwaitingInputs,
    handleXCardAction,
    handleStop,
  }
}
