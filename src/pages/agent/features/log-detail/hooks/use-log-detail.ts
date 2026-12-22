import { useMemo } from 'react'
import {
  useFetchAgentSession,
  useFetchMessageTrace,
} from '@/hooks/use-agent-request'
import {
  sessionOutcome,
  isAgentTaskCancellation,
  extractLatestSessionOutput,
  extractSessionLatestMessageId,
} from '@/pages/agent/adapters/session'
import { buildTraceRunViewModel } from '@/pages/agent/adapters/trace'
import { useTranscript } from '@/lib/chat/transcript-store'
import { runtimeStepError } from '../../runtime-workbench/thought-chain-utils'
import { createRuntimeRows } from '../../runtime-workbench/runtime-transcript'
import {
  AgentRuntimeStatus,
  type RuntimeMessage,
} from '../../runtime-workbench/types'
import type {
  AgentSession,
  AgentSessionMessage,
  AgentTraceItem,
} from '@/types/agent'
import type { BeginQuery } from '../../../types'
import { getOrderedBeginInputEntries } from '../../../utils/begin-input-order'
import type { LogDetailSource, LogDetailViewModel } from '../types'

/** What a stored session's detail subscribes to: it has no live rows. */
const NO_ROWS = createRuntimeRows()

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function toBeginInputs(value: unknown): BeginQuery[] {
  if (!isRecord(value)) {
    return []
  }

  return getOrderedBeginInputEntries(value as Record<string, BeginQuery>).map(
    ([key, field]) => {
      const record: Record<string, unknown> = isRecord(field)
        ? field
        : { value: field }
      return {
        key,
        type: typeof record.type === 'string' ? record.type : 'line',
        value: String(record.value ?? ''),
        optional: Boolean(record.optional),
        name:
          typeof record.name === 'string'
            ? record.name
            : typeof record.label === 'string'
              ? record.label
              : key,
        label: typeof record.label === 'string' ? record.label : undefined,
        required: Boolean(record.required),
        options: Array.isArray(record.options)
          ? (record.options as BeginQuery['options'])
          : undefined,
      }
    },
  )
}

function latestAssistantMessage(messages: RuntimeMessage[]) {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index]
    if (message?.role === 'assistant' && !message.sourceMessageId) {
      return message
    }
  }

  return undefined
}

function mapRuntimeMessage(message: RuntimeMessage): AgentSessionMessage {
  return {
    id: message.sourceMessageId ? message.id : message.messageId || message.id,
    ...(message.tips
      ? { runtime_pause: { tips: message.tips, answer_completed: false } }
      : {}),
    role: message.role,
    content: message.content,
    files: message.files,
    reference: message.reference,
    error: message.error,
    taskId: message.taskId,
  }
}

function mapRuntimeStatus(
  status: AgentRuntimeStatus,
): LogDetailViewModel['status'] {
  if (
    status === AgentRuntimeStatus.RUNNING ||
    status === AgentRuntimeStatus.PREPARING
  ) {
    return 'running'
  }
  if (status === AgentRuntimeStatus.SUCCESS) {
    return 'success'
  }
  if (status === AgentRuntimeStatus.ERROR) return 'error'
  if (status === AgentRuntimeStatus.STOPPED) return 'stopped'
  if (status === AgentRuntimeStatus.INTERRUPTED) return 'interrupted'
  if (status === AgentRuntimeStatus.IDLE) {
    return 'idle'
  }

  return 'unknown'
}

function isTerminalStatus(status: LogDetailViewModel['status']) {
  return (
    status === 'success' ||
    status === 'error' ||
    status === 'stopped' ||
    status === 'interrupted'
  )
}

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

// Usage is per run. Never sum node reports or carry over an earlier turn.
// Some providers report only a total, even when other calls in the run split it.
function runUsage(
  events: RuntimeMessage['logEvents'],
): LogDetailViewModel['usage'] {
  const usage = events?.findLast(({ event }) => event === 'workflow_finished')
    ?.data.usage
  if (!usage || typeof usage !== 'object') return
  const {
    calls,
    total_tokens: total,
    prompt_tokens: input,
    completion_tokens: output,
  } = usage as Record<string, unknown>
  if (!isCount(calls) || !isCount(total)) return
  const split =
    isCount(input) && isCount(output) && input + output === total
      ? { input, output }
      : undefined
  return { calls, total, split }
}

export function buildLiveLogDetailViewModel(params: {
  controllerStatus: AgentRuntimeStatus
  controllerCanvasId?: string
  controllerSessionId?: string
  controllerSessionName?: string
  beginInputs: BeginQuery[]
  messages: RuntimeMessage[]
  runtimeEvents?: RuntimeMessage['logEvents']
  currentMessageId?: string
  traceItems: AgentTraceItem[]
  traceLoading?: boolean
  lastError?: string
}): LogDetailViewModel {
  const latestAssistant = latestAssistantMessage(params.messages)
  const status = mapRuntimeStatus(params.controllerStatus)
  const terminal = isTerminalStatus(status)
  const events = params.runtimeEvents || []
  const last = events.at(-1)
  const recovered =
    status === 'success' &&
    !params.lastError &&
    !latestAssistant?.error &&
    last?.event === 'workflow_finished' &&
    !!last.data?.outputs &&
    typeof last.data.outputs === 'object' &&
    !runtimeStepError(last.data) &&
    !events.some(
      (e, index) =>
        e.event === 'error' ||
        (e.event === 'workflow_finished' && index !== events.length - 1) ||
        isAgentTaskCancellation(runtimeStepError(e.data)),
    ) &&
    events.some((e) => e.event === 'node_finished' && runtimeStepError(e.data))
  const messageId = params.currentMessageId || latestAssistant?.messageId

  return {
    usage: terminal ? runUsage(params.runtimeEvents) : undefined,
    sessionId: params.controllerSessionId,
    sessionName: params.controllerSessionName,
    status,
    errorMessage: params.lastError || latestAssistant?.error,
    inputs: params.beginInputs,
    files: params.messages.flatMap((message) => message.files || []),
    latestOutput: latestAssistant?.content
      ? { kind: 'text', value: latestAssistant.content }
      : undefined,
    transcript: params.messages.map(mapRuntimeMessage),
    traceItems: terminal ? params.traceItems : [],
    traceRun: buildTraceRunViewModel({
      recovered,
      canvasId: params.controllerCanvasId,
      sessionId: params.controllerSessionId,
      messageId,
      traceItems: terminal ? params.traceItems : [],
      runtimeEvents: params.runtimeEvents?.map((event) => ({
        event: event.event,
        data: event.data,
      })),
      raw: {
        messages: params.messages,
        traceItems: terminal ? params.traceItems : [],
      },
    }),
    traceUnavailableReason:
      terminal && !messageId
        ? 'no-message-id'
        : terminal && params.traceLoading
          ? 'fetching'
          : terminal && params.traceItems.length === 0
            ? 'redis-evicted'
            : undefined,
  }
}

export function buildSessionLogDetailViewModel(params: {
  session?: AgentSession
  canvasId?: string
  traceItems: AgentTraceItem[]
  traceLoading?: boolean
  latestMessageId?: string
  traceError?: unknown
}): LogDetailViewModel {
  const session = params.session
  const { status, recovered, runtimeEvents, errorMessage } = sessionOutcome(
    session,
    params.traceItems,
  )
  const source =
    typeof session?.source === 'string' && session.source.trim()
      ? session.source
      : undefined
  const latestOutput = extractLatestSessionOutput(session)
  const inputs = toBeginInputs(
    (session as Record<string, unknown> | undefined)?.inputs,
  )

  return {
    sessionId: session?.id,
    sessionName: session?.name,
    source,
    status,
    errorMessage,
    inputs,
    files: [],
    latestOutput,
    transcript: session?.messages || [],
    traceItems: params.traceItems,
    traceRun: buildTraceRunViewModel({
      recovered,
      canvasId: params.canvasId,
      sessionId: session?.id,
      messageId: params.latestMessageId,
      traceItems: params.traceItems,
      runtimeEvents,
      queryError: params.traceError,
      raw: {
        session,
        traceItems: params.traceItems,
        runtimeEvents,
      },
    }),
    traceUnavailableReason: !params.latestMessageId
      ? 'no-message-id'
      : params.traceLoading
        ? 'fetching'
        : params.traceItems.length === 0
          ? 'redis-evicted'
          : undefined,
    rawSession: session,
  }
}

export function useLogDetail(source: LogDetailSource) {
  const sessionQuery = useFetchAgentSession(
    source.mode === 'session' ? source.canvasId : undefined,
    source.mode === 'session' ? source.sessionId : undefined,
  )

  // Keep the timeline mounted throughout a run. Subscribe to the full
  // transcript only once there is a finished turn to inspect.
  const liveStatus =
    source.mode === 'live' ? mapRuntimeStatus(source.controller.status) : 'idle'
  const liveTerminal =
    source.mode === 'live' &&
    source.controller.summary.lastRunAt !== undefined &&
    isTerminalStatus(liveStatus)
  const liveMessages = useTranscript(
    liveTerminal ? source.controller.rows : NO_ROWS,
    (state) => state.messages,
  )
  const liveMessageId =
    source.mode === 'live'
      ? source.controller.currentMessageId ||
        latestAssistantMessage(liveMessages)?.messageId
      : undefined
  const sessionLatestMessageId =
    source.mode === 'session'
      ? extractSessionLatestMessageId(sessionQuery.data)
      : undefined

  const traceQuery = useFetchMessageTrace(
    source.mode === 'live'
      ? liveTerminal
        ? source.controller.canvasId
        : undefined
      : source.canvasId,
    source.mode === 'live'
      ? liveTerminal
        ? liveMessageId
        : undefined
      : sessionLatestMessageId,
  )

  const viewModel = useMemo(() => {
    if (source.mode === 'live') {
      return buildLiveLogDetailViewModel({
        controllerStatus: source.controller.status,
        controllerCanvasId: source.controller.canvasId,
        controllerSessionId: source.controller.sessionId,
        controllerSessionName: source.controller.summary.sessionName,
        beginInputs: source.controller.beginInputs,
        messages: liveMessages,
        runtimeEvents: liveTerminal ? source.controller.logEvents : undefined,
        currentMessageId: liveMessageId,
        traceItems: traceQuery.data,
        traceLoading: traceQuery.isLoading,
        lastError: source.controller.lastError,
      })
    }

    return buildSessionLogDetailViewModel({
      session: sessionQuery.data,
      canvasId: source.canvasId,
      traceItems: traceQuery.data,
      traceLoading: traceQuery.isLoading,
      latestMessageId: sessionLatestMessageId,
      traceError: traceQuery.isError ? traceQuery.error : undefined,
    })
  }, [
    liveMessageId,
    liveMessages,
    liveTerminal,
    sessionLatestMessageId,
    sessionQuery.data,
    source,
    traceQuery.data,
    traceQuery.error,
    traceQuery.isError,
    traceQuery.isLoading,
  ])

  return {
    viewModel,
    liveTerminal,
    isLoading:
      source.mode === 'session' ? sessionQuery.isLoading : traceQuery.isLoading,
    isError:
      source.mode === 'session' ? sessionQuery.isError : traceQuery.isError,
    error: source.mode === 'session' ? sessionQuery.error : traceQuery.error,
    isTraceLoading: traceQuery.isLoading,
    isTraceError: traceQuery.isError,
    traceError: traceQuery.error,
    refetchTrace: traceQuery.refetch,
    refetchSession: sessionQuery.refetch,
  }
}
