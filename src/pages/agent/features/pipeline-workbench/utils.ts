import { downloadJsonFile } from '@/lib/download'
import type { AgentTraceItem } from '@/types/agent'
import {
  PipelineRuntimeStatus,
  PipelineWorkbenchView,
  type PipelineRunFile,
  type PipelineWorkbenchSummary,
} from './types'

const END_COMPONENT_ID = 'END'
const DATAFLOW_RESULT_PATH = '/dataflow-result'

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function lastRow(item?: AgentTraceItem) {
  const row: unknown = Array.isArray(item?.trace)
    ? item.trace.at(-1)
    : undefined
  return isRecord(row) ? row : undefined
}

export function pipelineStepStatus(item: AgentTraceItem) {
  const row = lastRow(item)
  const progress = row?.progress
  const status = String(item.status || '').toLowerCase()
  if (
    ['cancelled', 'canceled', 'stopped'].includes(status) ||
    (typeof progress === 'number' &&
      progress < 0 &&
      typeof row?.message === 'string' &&
      row.message.includes('[CANCEL]'))
  )
    return 'stopped'
  if (
    ['fail', 'failed', 'error'].includes(status) ||
    (typeof progress === 'number' && progress < 0)
  )
    return 'error'
  if (progress === 1) return 'success'
  if (typeof progress === 'number') return 'running'
  return status
}

export function pipelineTraceStatus(trace?: AgentTraceItem[]) {
  if (!Array.isArray(trace)) return
  for (const item of trace) {
    const status = pipelineStepStatus(item)
    if (status === 'stopped') return PipelineRuntimeStatus.STOPPED
    if (status === 'error') return PipelineRuntimeStatus.ERROR
  }
  const end = trace.at(-1)
  if (end?.component_id !== END_COMPONENT_ID) return
  const row = lastRow(end)
  // Older snapshots contain only the final message. When progress is
  // supplied, only a completed END can supply output.
  if (
    row?.progress === 1 ||
    (row?.progress === undefined &&
      typeof row?.message === 'string' &&
      row.message.trim() &&
      !['running', 'pending'].includes(pipelineStepStatus(end)))
  )
    return PipelineRuntimeStatus.SUCCESS
  return undefined
}

export function isPipelineCompleted(trace?: AgentTraceItem[]): boolean {
  return pipelineTraceStatus(trace) === PipelineRuntimeStatus.SUCCESS
}

export function findPipelineEndOutput(trace?: AgentTraceItem[]): unknown {
  if (!isPipelineCompleted(trace)) return undefined
  const message = lastRow(trace?.at(-1))?.message
  if (typeof message !== 'string' || !message.trim()) return undefined
  try {
    return JSON.parse(message)
  } catch {
    return message
  }
}

export function isPipelineEndOutputEmpty(trace?: AgentTraceItem[]): boolean {
  const output = findPipelineEndOutput(trace)
  return output === undefined || output === null || output === ''
}

export function findLastFailureMessage(trace?: AgentTraceItem[]) {
  const item = trace?.findLast(
    (step) =>
      step.component_id !== END_COMPONENT_ID &&
      pipelineStepStatus(step) === 'error',
  )
  const message = item?.message || lastRow(item)?.message
  return typeof message === 'string' ? message : undefined
}

export { downloadJsonFile }

export function buildPipelineSummary(params: {
  status: PipelineRuntimeStatus
  currentView: PipelineWorkbenchView
  messageCount: number
  hasLogs: boolean
  outputAvailable: boolean
  lastRunAt?: number
  lastMessageId?: string
  lastTaskId?: string
  lastError?: string
  uploadedFile?: PipelineRunFile
  resultPath?: string
}): PipelineWorkbenchSummary {
  return {
    status: params.status,
    currentView: params.currentView,
    messageCount: params.messageCount,
    hasLogs: params.hasLogs,
    outputAvailable: params.outputAvailable,
    lastRunAt: params.lastRunAt,
    lastMessageId: params.lastMessageId,
    lastTaskId: params.lastTaskId,
    lastError: params.lastError,
    uploadedFile: params.uploadedFile,
    resultPath: params.resultPath,
  }
}

export {
  extractMessageIdFromPayload,
  resolvePipelineRunMessageId,
} from './pipeline-response'

type PipelineInputItem = Record<string, unknown> & { key?: string }

export function buildPipelineInputObject(values: readonly PipelineInputItem[]) {
  return values.reduce<Record<string, unknown>>((result, item) => {
    if (!item?.key) {
      return result
    }

    const { key, ...rest } = item
    result[key] = rest
    return result
  }, {})
}

export function normalizePipelineRunFile(
  file: unknown,
): PipelineRunFile | undefined {
  if (!isRecord(file)) {
    return undefined
  }

  return file as PipelineRunFile
}

export function findFirstPipelineRunFile(
  values: readonly PipelineInputItem[],
): PipelineRunFile | undefined {
  for (const item of values) {
    const value = item?.value
    if (!Array.isArray(value)) {
      continue
    }

    const file = value.map(normalizePipelineRunFile).find(Boolean)
    if (file) {
      return file
    }
  }

  return undefined
}

export function buildPipelineResultPath(params: {
  agentId?: string
  agentTitle?: string
  messageId?: string
  file?: PipelineRunFile
}): string | undefined {
  const docId = params.file?.id
  if (!params.agentId || !params.messageId || !docId) {
    return undefined
  }

  const searchParams = new URLSearchParams()
  searchParams.set('id', params.messageId)
  searchParams.set('agent_id', params.agentId)
  searchParams.set('doc_id', docId)
  searchParams.set('type', 'dataflow')
  searchParams.set('is_read_only', 'true')

  if (params.agentTitle) {
    searchParams.set('agent_title', params.agentTitle)
  }
  if (typeof params.file?.created_by === 'string' && params.file.created_by) {
    searchParams.set('created_by', params.file.created_by)
  }
  if (typeof params.file?.extension === 'string' && params.file.extension) {
    searchParams.set('extension', params.file.extension)
  }

  return `${DATAFLOW_RESULT_PATH}?${searchParams.toString()}`
}
