import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { APIError } from '@/api/client-types'
import { agentAPI } from '@/api/agent'
import { useCancelDataflow, useFetchAgent } from '@/hooks/use-agent-request'
import { agentQueryKeys } from '@/hooks/use-agent-query'
import { resolveLocalizedText } from '@/lib/agent'
import { toast } from '@/lib/toast'
import type { AgentTraceItem } from '@/types/agent'
import { adaptAgentTraceItems } from '../../../adapters'
import { compilerConfigured } from '../../../constant/compiler'
import { BeginId, Operator } from '../../../constant'
import { useGetBeginNodeDataInputs } from '../../../hooks/use-get-begin-query'
import { useSaveGraph } from '../../../hooks/use-save-graph'
import { useTaskRunOwner } from '../../../hooks/use-task-run-owner'
import { withoutHistory } from '../../../history/graph-history'
import useGraphStore from '../../../store'
import type { BeginQuery } from '../../../types'
import { buildBeginQueryWithObject } from '../../../utils'
import {
  PipelineRuntimeStatus,
  PipelineWorkbenchView,
  type PipelineRuntimeController,
} from '../types'
import {
  buildPipelineResultPath,
  buildPipelineInputObject,
  buildPipelineSummary,
  downloadJsonFile,
  findFirstPipelineRunFile,
  findPipelineEndOutput,
  pipelineTraceStatus,
  resolvePipelineRunMessageId,
} from '../utils'

const PIPELINE_TRACE_INTERVAL = 2000
const EMPTY_TRACE_WAIT = 60_000
const TRACE_WAIT = 30 * 60_000

interface UsePipelineWorkbenchOptions {
  canvasId?: string
  currentView: PipelineWorkbenchView
  onViewChange: (view: PipelineWorkbenchView) => void
  onSummaryChange?: (summary: PipelineRuntimeController['summary']) => void
}

export function usePipelineWorkbench({
  canvasId,
  currentView,
  onViewChange,
  onSummaryChange,
}: UsePipelineWorkbenchOptions): PipelineRuntimeController {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const invalidCompiler = useGraphStore((state) =>
    state.nodes?.some(
      ({ data }) =>
        data.label === Operator.Compiler && !compilerConfigured(data.form),
    ),
  )
  const getNode = useGraphStore((state) => state.getNode)
  const findNodeByName = useGraphStore((state) => state.findNodeByName)
  const updateNodeForm = useGraphStore((state) => state.updateNodeForm)
  const beginInputs = useGetBeginNodeDataInputs()
  const { agent } = useFetchAgent(canvasId)
  const { saveGraph, loading: saving } = useSaveGraph(canvasId, false)
  const { cancelDataflow, isLoading: cancelling } = useCancelDataflow()

  const [status, setStatus] = useState<PipelineRuntimeStatus>(
    PipelineRuntimeStatus.IDLE,
  )
  const [messageId, setMessageId] = useState<string>('')
  const [watchSince, setWatchSince] = useState(0)
  const [lastRunAt, setLastRunAt] = useState<number>()
  const [lastError, setLastError] = useState<string>()
  const [lastTaskId, setLastTaskId] = useState<string>()
  const [uploadedFile, setUploadedFile] =
    useState<PipelineRuntimeController['uploadedFile']>()
  const owner = useTaskRunOwner(canvasId)

  // The first ID is usable immediately. Only a clean acknowledgement
  // (or a manual log refresh after interruption) can confirm the result.
  const traceId = lastTaskId || ''
  const traceQuery = useQuery<AgentTraceItem[]>({
    queryKey: agentQueryKeys.pipelineTrace(canvasId, traceId),
    enabled: Boolean(
      canvasId && traceId && status === PipelineRuntimeStatus.RUNNING,
    ),
    retry: false,
    queryFn: async () =>
      adaptAgentTraceItems(await agentAPI.fetchTrace(canvasId || '', traceId)),
    refetchInterval: () =>
      status === PipelineRuntimeStatus.RUNNING
        ? PIPELINE_TRACE_INTERVAL
        : false,
    gcTime: 0,
    initialData: [],
  })

  const trace = useMemo(() => traceQuery.data || [], [traceQuery.data])
  const endOutput = useMemo(
    () =>
      status === PipelineRuntimeStatus.SUCCESS
        ? findPipelineEndOutput(trace)
        : undefined,
    [status, trace],
  )
  const outputAvailable =
    endOutput !== undefined && endOutput !== null && endOutput !== ''
  const terminal = pipelineTraceStatus(trace)
  const unconfirmed = t('agent.pipelineRun.notices.unconfirmed')
  if (
    status === PipelineRuntimeStatus.RUNNING &&
    messageId &&
    !traceQuery.isFetching
  ) {
    if (traceQuery.isError) {
      setStatus(PipelineRuntimeStatus.INTERRUPTED)
      setLastError(unconfirmed)
    } else if (terminal) {
      setStatus(terminal)
      if (terminal === PipelineRuntimeStatus.ERROR)
        setLastError(t('agent.runtime.runFailed'))
      if (terminal === PipelineRuntimeStatus.STOPPED)
        setLastError(t('agent.runtime.pipelineRunStopped'))
    } else if (
      traceQuery.dataUpdatedAt - watchSince >=
      (trace.length ? TRACE_WAIT : EMPTY_TRACE_WAIT)
    ) {
      setStatus(PipelineRuntimeStatus.INTERRUPTED)
      setLastError(unconfirmed)
    }
  }

  useEffect(() => {
    if (
      status === PipelineRuntimeStatus.SUCCESS ||
      status === PipelineRuntimeStatus.ERROR ||
      status === PipelineRuntimeStatus.STOPPED
    ) {
      const attempt = owner.current.current
      if (attempt) owner.finish(attempt)
    }
  }, [owner, status])

  const handleRefresh = async () => {
    const attempt = owner.current.current
    if (!attempt?.taskId || !owner.owns(attempt) || traceQuery.isFetching)
      return
    if (traceId) {
      const result = await traceQuery.refetch()
      if (
        !owner.owns(attempt) ||
        attempt.controller.signal.aborted ||
        result.isError
      )
        return
    }
    setWatchSince(Date.now())
    setMessageId(attempt.taskId)
    setLastError(undefined)
    setStatus(PipelineRuntimeStatus.RUNNING)
  }

  const resolveCanvasTitle = useMemo(
    () => resolveLocalizedText(agent?.title, t('agent.unnamedAsset')),
    [agent?.title, t],
  )
  const resultPath = useMemo(
    () =>
      buildPipelineResultPath({
        agentId: canvasId,
        agentTitle: resolveCanvasTitle,
        messageId,
        file: uploadedFile,
      }),
    [canvasId, messageId, resolveCanvasTitle, uploadedFile],
  )

  const saveCurrentGraph = useCallback(async () => {
    if (!canvasId) {
      toast.error(t('agent.pipelineRun.notices.missingCanvasForSave'))
      return false
    }

    const saved = await saveGraph(resolveCanvasTitle)
    if (!saved) {
      toast.error(t('agent.pipelineRun.notices.saveFailed'))
      return false
    }
    return true
  }, [canvasId, resolveCanvasTitle, saveGraph, t])

  const clearPipelineState = useCallback(() => {
    owner.reset()
    setMessageId('')
    setLastTaskId(undefined)
    setLastError(undefined)
    setUploadedFile(undefined)
    setStatus(PipelineRuntimeStatus.IDLE)
  }, [owner])

  const handleRun = useCallback(
    async (values: BeginQuery[]) => {
      if (!canvasId) {
        toast.error(t('agent.pipelineRun.notices.missingCanvasForRun'))
        return
      }

      clearPipelineState()
      if (invalidCompiler || !findNodeByName(Operator.Tokenizer)) {
        const message = invalidCompiler
          ? t('flow.compilerRequired')
          : t('agent.pipelineRun.notices.tokenizerRequired')
        setLastError(message)
        setStatus(PipelineRuntimeStatus.ERROR)
        onViewChange(PipelineWorkbenchView.RUN)
        toast.warning(message)
        return
      }

      const beginNode = getNode(BeginId)
      const currentInputs = (beginNode?.data?.form?.inputs || {}) as Record<
        string,
        BeginQuery
      >
      const nextInputs = buildBeginQueryWithObject(currentInputs, values)
      if (beginNode)
        withoutHistory(() => updateNodeForm(BeginId, nextInputs, ['inputs']))

      const attempt = owner.begin()
      const isActive = () =>
        owner.owns(attempt) && !attempt.controller.signal.aborted
      setStatus(PipelineRuntimeStatus.PREPARING)

      const saved = await saveCurrentGraph()
      if (!isActive()) return
      if (!saved) {
        setLastError(t('agent.pipelineRun.notices.saveFailed'))
        setStatus(PipelineRuntimeStatus.ERROR)
        return
      }

      const runtimeInputs = buildPipelineInputObject(
        values as unknown as Array<Record<string, unknown> & { key?: string }>,
      )
      const primaryFile = findFirstPipelineRunFile(
        values as unknown as Array<Record<string, unknown> & { key?: string }>,
      )
      const filesPayload = values
        .filter((item) => Array.isArray(item?.value as unknown))
        .flatMap((item) => (item.value as unknown as unknown[]) || [])

      setUploadedFile(primaryFile)
      setStatus(PipelineRuntimeStatus.RUNNING)
      setLastRunAt(Date.now())

      const abortController = attempt.controller

      try {
        const response = await agentAPI.runAgent(
          {
            id: canvasId,
            query: '',
            session_id: null,
            files: filesPayload,
            inputs: runtimeInputs,
          },
          {
            signal: abortController.signal,
          },
        )

        if (!isActive()) {
          await response.body?.cancel()
          return
        }
        const resolvedMessageId = await resolvePipelineRunMessageId(response, {
          signal: abortController.signal,
          onMessageId: (id) => {
            if (!isActive()) return
            // Preserve the queued task for Stop even while the SSE tail is pending.
            attempt.taskId = id
            setLastTaskId(id)
            onViewChange(PipelineWorkbenchView.LOG)
          },
        })
        if (!isActive()) return
        if (!resolvedMessageId)
          throw new APIError(
            response.status,
            'MISSING_ID',
            'Missing message_id',
          )
        setWatchSince(Date.now())
        setMessageId(resolvedMessageId)
      } catch (error) {
        if (!isActive()) return
        const isAbort =
          error instanceof DOMException && error.name === 'AbortError'
        if (
          !isAbort &&
          attempt.taskId &&
          (!(error instanceof APIError) ||
            error.code === 'INCOMPLETE_STREAM' ||
            error.code === 'INVALID_STREAM')
        ) {
          setStatus(PipelineRuntimeStatus.INTERRUPTED)
          setLastError(unconfirmed)
          return
        }
        owner.finish(attempt)
        const errorMessage = t(
          isAbort
            ? 'agent.runtime.pipelineRunStopped'
            : attempt.taskId
              ? 'agent.runtime.runFailed'
              : 'agent.runtime.pipelineStartFailed',
        )
        setLastError(errorMessage)
        setStatus(
          isAbort ? PipelineRuntimeStatus.STOPPED : PipelineRuntimeStatus.ERROR,
        )

        if (!isAbort) {
          toast.error(errorMessage)
        }
      }
    },
    [
      canvasId,
      clearPipelineState,
      findNodeByName,
      invalidCompiler,
      getNode,
      onViewChange,
      owner,
      saveCurrentGraph,
      t,
      unconfirmed,
      updateNodeForm,
    ],
  )

  const handleCancel = useCallback(async () => {
    const attempt = owner.requestStop()
    if (!attempt) return
    attempt.controller.abort()
    setStatus(PipelineRuntimeStatus.STOPPED)
    setLastError(t('agent.runtime.listeningStopped'))
    if (!attempt.taskId) return
    try {
      await cancelDataflow(attempt.taskId)
      if (owner.owns(attempt)) setLastError(t('agent.runtime.cancelRequested'))
    } catch {
      if (!owner.owns(attempt)) return
      const message = t('agent.runtime.cancelRequestFailed')
      setLastError(message)
      toast.error(message)
    }
  }, [cancelDataflow, owner, t])

  const handleReset = useCallback(() => {
    clearPipelineState()
    setLastRunAt(undefined)
  }, [clearPipelineState])

  const handleDownloadOutput = useCallback(() => {
    if (!outputAvailable) {
      toast.error(t('agent.pipelineRun.notices.noDownloadableOutput'))
      return
    }
    const filename = `${resolveCanvasTitle || 'pipeline-output'}.json`
    downloadJsonFile(endOutput, filename)
  }, [endOutput, outputAvailable, resolveCanvasTitle, t])

  const handleOpenResult = useCallback(() => {
    if (!outputAvailable) {
      toast.info(t('agent.pipelineRun.notices.noResult'))
      return
    }

    if (!resultPath) {
      toast.info(t('agent.pipelineRun.notices.resultMissingDocId'))
      return
    }

    navigate(resultPath)
  }, [navigate, outputAvailable, resultPath, t])

  const summary = useMemo(
    () =>
      buildPipelineSummary({
        status,
        currentView,
        messageCount: trace.length,
        hasLogs: trace.length > 0,
        outputAvailable,
        lastRunAt,
        lastMessageId: messageId || undefined,
        lastTaskId,
        lastError,
        uploadedFile,
        resultPath,
      }),
    [
      currentView,
      lastError,
      lastRunAt,
      lastTaskId,
      messageId,
      outputAvailable,
      resultPath,
      status,
      trace.length,
      uploadedFile,
    ],
  )

  useEffect(() => {
    onSummaryChange?.(summary)
  }, [onSummaryChange, summary])

  const [previousCanvasId, setPreviousCanvasId] = useState(canvasId)
  if (previousCanvasId !== canvasId) {
    setPreviousCanvasId(canvasId)
    setMessageId('')
    setLastTaskId(undefined)
    setLastError(undefined)
    setUploadedFile(undefined)
    setStatus(PipelineRuntimeStatus.IDLE)
  }

  return {
    canvasId,
    beginInputs,
    status,
    loading:
      status === PipelineRuntimeStatus.RUNNING ||
      status === PipelineRuntimeStatus.PREPARING,
    saving,
    cancelling,
    hasLogs: trace.length > 0,
    outputAvailable,
    trace,
    endOutput,
    lastError,
    lastMessageId: messageId || undefined,
    lastTaskId,
    uploadedFile,
    resultPath,
    summary,
    handleRun,
    handleCancel,
    handleReset,
    handleRefresh,
    refreshing: traceQuery.isFetching,
    handleDownloadOutput,
    handleOpenResult,
  }
}
