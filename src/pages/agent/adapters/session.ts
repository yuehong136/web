import type {
  AgentSession,
  AgentSessionListResponse,
  AgentSessionMessage,
  AgentTraceItem,
} from '@/types/agent'
import type { TraceRuntimeEvent } from './trace'
import { extractTraceErrorMessage } from './trace'

export type AgentSessionRuntimeStatus =
  'success' | 'error' | 'stopped' | 'unknown'

/** Only compare fields the Agent protocol reserves for the task outcome. */
export const isAgentTaskCancellation = (value: unknown) =>
  value === 'Task has been canceled'

export interface ExtractedSessionOutput {
  kind: 'text' | 'json'
  value: unknown
}

const SYNTHETIC_MESSAGE_ID_PATTERN = /^(user|assistant|system|message)-\d+/

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function normalizeOutput(value: unknown): ExtractedSessionOutput | undefined {
  if (value === undefined || value === null || value === '') {
    return undefined
  }

  if (typeof value === 'string') {
    return { kind: 'text', value }
  }

  return { kind: 'json', value }
}

function pickStructuredAnswer(record: Record<string, unknown>) {
  return (
    record._answer ??
    record.answer ??
    record.content ??
    record.output ??
    record.outputs
  )
}

function parseSessionDsl(
  session: AgentSession | undefined,
): Record<string, unknown> | undefined {
  const dsl = (session as Record<string, unknown> | undefined)?.dsl
  if (!dsl) {
    return undefined
  }

  if (typeof dsl === 'string') {
    try {
      return JSON.parse(dsl) as Record<string, unknown>
    } catch {
      return undefined
    }
  }

  return isRecord(dsl) ? dsl : undefined
}

function unwrapOutputValue(value: unknown): unknown {
  if (isRecord(value) && 'value' in value) {
    return value.value
  }

  if (isRecord(value) && typeof value.type === 'string') {
    return undefined
  }

  return value
}

function unwrapComponentOutputs(value: unknown): Record<string, unknown> {
  if (!isRecord(value)) {
    return {}
  }

  const outputs: Record<string, unknown> = {}

  Object.entries(value).forEach(([key, output]) => {
    outputs[key] = unwrapOutputValue(output)
  })

  return outputs
}

function unwrapComponentInputs(
  value: unknown,
): Record<string, unknown> | undefined {
  if (!isRecord(value)) {
    return undefined
  }

  const inputs: Record<string, unknown> = {}

  Object.entries(value).forEach(([key, input]) => {
    const normalizedInput = unwrapOutputValue(input)
    if (
      normalizedInput !== undefined &&
      normalizedInput !== null &&
      normalizedInput !== ''
    ) {
      inputs[key] = normalizedInput
    }
  })

  return Object.keys(inputs).length > 0 ? inputs : undefined
}

function compactVisibleOutputs(
  outputs: Record<string, unknown>,
): Record<string, unknown> {
  const visibleOutputs: Record<string, unknown> = {}

  Object.entries(outputs).forEach(([key, output]) => {
    if (key.startsWith('_')) {
      return
    }

    if (output === undefined || output === null || output === '') {
      return
    }

    if (Array.isArray(output) && output.length === 0) {
      return
    }

    if (isRecord(output) && Object.keys(output).length === 0) {
      return
    }

    visibleOutputs[key] = output
  })

  return visibleOutputs
}

function normalizeDslPath(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return []
  }

  return value.flatMap((item) => {
    if (Array.isArray(item)) {
      return item.filter(
        (nodeId): nodeId is string => typeof nodeId === 'string',
      )
    }

    return typeof item === 'string' ? [item] : []
  })
}

function getLatestUserContent(session: AgentSession | undefined) {
  const messages = session?.messages || []

  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index]
    if (message?.role !== 'user') {
      continue
    }

    return typeof message.content === 'string' ? message.content : undefined
  }

  return undefined
}

function getSessionMessages(payload: AgentSession | undefined) {
  if (Array.isArray(payload?.messages)) {
    return payload.messages
  }

  const record = payload as Record<string, unknown> | undefined
  return Array.isArray(record?.message)
    ? (record.message as AgentSessionMessage[])
    : []
}

export function adaptAgentSessionMessage(
  payload: AgentSessionMessage | undefined,
): AgentSessionMessage {
  if (!payload) {
    return {}
  }

  return {
    ...payload,
    id:
      payload.id ||
      `${payload.role || 'message'}-${payload.create_time || payload.update_time || Date.now()}`,
  }
}

export function adaptAgentSession(
  payload: AgentSession | undefined,
): AgentSession {
  const original = getSessionMessages(payload)
  const messages = original.map(adaptAgentSessionMessage)
  // Python embeds references on the answer. Older sessions return one
  // group per assistant turn, excluding the opening greeting.
  const groups = payload?.reference
  if (Array.isArray(groups) && groups.length) {
    const keyed = groups.some(
      (group) => isRecord(group) && 'message_id' in group,
    )
    if (keyed) {
      // Never use array positions to fill a gap in an ID-keyed response.
      const byId = new Map<string, unknown>()
      for (const group of groups) {
        if (
          !isRecord(group) ||
          typeof group.message_id !== 'string' ||
          !group.message_id
        )
          continue
        const id = group.message_id
        byId.set(id, byId.has(id) ? undefined : group)
      }
      // Synthesized display IDs and repeated answer IDs are not identities.
      const answers = new Map<string, AgentSessionMessage | undefined>()
      original.forEach((row, index) => {
        if (index === 0 || row?.role !== 'assistant' || !row.id) return
        answers.set(row.id, answers.has(row.id) ? undefined : messages[index])
      })
      for (const [id, message] of answers) {
        if (!message || message.reference !== undefined) continue
        const group = byId.get(id)
        if (group) message.reference = group
      }
    } else {
      const answers = messages.filter(
        (message, index) => index > 0 && message.role === 'assistant',
      )
      if (answers.length === groups.length)
        answers.forEach((message, index) => {
          if (message.reference === undefined) message.reference = groups[index]
        })
    }
  }
  const session = {
    ...payload,
    id: payload?.id || '',
    name: payload?.name || '未命名会话',
    message_count: payload?.message_count ?? messages.length,
    messages,
  }

  const latestMessageId = extractSessionLatestMessageId(session)
  const latestOutput = extractLatestSessionOutput(session)?.value

  return {
    ...session,
    latestMessageId,
    latestOutput,
  }
}

export function adaptAgentSessionList(
  payload: AgentSessionListResponse | AgentSession[] | undefined,
): AgentSessionListResponse {
  if (Array.isArray(payload)) {
    const sessions = payload.map(adaptAgentSession)
    return {
      sessions,
      total: sessions.length,
    }
  }

  const sessions = (payload?.sessions || []).map(adaptAgentSession)
  return {
    sessions,
    total: payload?.total ?? sessions.length,
  }
}

export function extractSessionLatestMessageId(
  session: AgentSession | undefined,
): string | undefined {
  const messages = session?.messages || []

  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index]
    if (message?.role && message.role !== 'assistant') {
      continue
    }

    const id = message?.id
    if (!id || SYNTHETIC_MESSAGE_ID_PATTERN.test(id)) {
      continue
    }

    return id
  }

  return undefined
}

export function extractLatestSessionOutput(
  session: AgentSession | undefined,
): ExtractedSessionOutput | undefined {
  const messages = session?.messages || []

  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index]
    if (message?.role && message.role !== 'assistant') {
      continue
    }

    const contentOutput = normalizeOutput(message?.content)
    if (contentOutput) {
      return contentOutput
    }
  }

  const sessionRecord = session as Record<string, unknown> | undefined
  const outputs = isRecord(sessionRecord?.outputs)
    ? sessionRecord.outputs
    : isRecord(sessionRecord?.output)
      ? sessionRecord.output
      : undefined

  if (!outputs) {
    return undefined
  }

  return normalizeOutput(pickStructuredAnswer(outputs) ?? outputs)
}

export function extractSessionRuntimeEvents(
  session: AgentSession | undefined,
): TraceRuntimeEvent[] {
  const dsl = parseSessionDsl(session)
  const components = isRecord(dsl?.components) ? dsl.components : undefined
  if (!components) {
    return []
  }

  const path = normalizeDslPath(dsl?.path)
  if (path.length === 0) {
    return []
  }

  const latestUserContent = getLatestUserContent(session)
  const events: TraceRuntimeEvent[] = []

  path.forEach((componentId) => {
    const component = components[componentId]
    if (!isRecord(component)) {
      return
    }

    const obj = isRecord(component.obj) ? component.obj : undefined
    const params = isRecord(obj?.params) ? obj.params : undefined
    const inputs =
      unwrapComponentInputs(params?.inputs) ||
      (componentId === 'begin' && latestUserContent
        ? { query: latestUserContent }
        : undefined)
    const outputs = unwrapComponentOutputs(params?.outputs)

    if (!obj) {
      return
    }

    const componentName =
      typeof obj.component_name === 'string' ? obj.component_name : componentId
    const error =
      typeof outputs._ERROR === 'string' ? outputs._ERROR : undefined
    const elapsedTime =
      typeof outputs._elapsed_time === 'number'
        ? outputs._elapsed_time
        : undefined

    events.push({
      event: 'node_finished',
      data: {
        component_id: componentId,
        component_name: componentName,
        component_type: componentName,
        inputs,
        outputs: compactVisibleOutputs(outputs),
        error,
        elapsed_time: elapsedTime,
      },
      raw: component,
    })
  })

  return events
}

export function extractSessionTitle(
  session: AgentSession | undefined,
  fallback = '未命名会话',
): string {
  if (session?.name?.trim()) {
    return session.name
  }

  const firstUserMessage = (session?.messages || []).find(
    (message) => message.role === 'user',
  )
  const content = firstUserMessage?.content

  return typeof content === 'string' && content.trim()
    ? content.trim()
    : fallback
}

// A persisted step error also appears on the exception path that handled it.
// Require both the committed turn and evidence of the handler in this run.
// A prologue, a previous answer or a configured but unvisited edge cannot do so.
function recoveredTurn(
  session: AgentSession | undefined,
  events: TraceRuntimeEvent[],
) {
  const user = session?.messages?.at(-2)
  const answer = session?.messages?.at(-1)
  if (
    session?.errors !== '' ||
    // Some older sources also supply a run status. Never override a
    // conflicting or unknown explicit outcome with the saved path.
    [session.status, session.runtime_status, session.state].some(
      (value) =>
        value != null &&
        (typeof value !== 'string' ||
          !/^(success|succeeded|done|completed|ok)$/i.test(value.trim())),
    ) ||
    user?.role !== 'user' ||
    answer?.role !== 'assistant' ||
    answer.runtime_pause ||
    typeof answer.id !== 'string' ||
    !answer.id.trim() ||
    answer.id !== user.id ||
    SYNTHETIC_MESSAGE_ID_PATTERN.test(answer.id)
  )
    return false

  const later = new Set<string>()
  let recovered = false
  for (let i = events.length - 1; i >= 0; i--) {
    const event = events[i]
    if (!event) return false
    const { data, raw } = event
    if (data?.error) {
      if (isAgentTaskCancellation(data.error)) return false
      const params = isRecord(raw) && isRecord(raw.obj) && raw.obj.params
      if (!isRecord(params)) return false
      const routed =
        params.exception_method === 'goto' &&
        Array.isArray(params.exception_goto) &&
        params.exception_goto.some(
          (id: unknown) => typeof id === 'string' && later.has(id),
        )
      const fallback =
        params.exception_method === 'comment' &&
        typeof params.exception_default_value === 'string' &&
        !!params.exception_default_value
      if (!routed && !fallback) return false
      recovered = true
    }
    if (typeof data?.component_id === 'string') later.add(data.component_id)
  }
  return recovered
}

export function sessionOutcome(
  session: AgentSession | undefined,
  fallbackTrace?: AgentTraceItem[],
) {
  const runtimeEvents = extractSessionRuntimeEvents(session)
  const stopped = isAgentTaskCancellation(session?.errors)
  const failure =
    typeof session?.errors === 'string' && session.errors.trim()
      ? session.errors
      : undefined
  const messageError = session?.messages?.some(
    (message) => isRecord(message) && message.error,
  )
  const stepError = runtimeEvents.some((event) => event.data?.error)
  const recovered =
    stepError && !messageError && recoveredTurn(session, runtimeEvents)
  let status: AgentSessionRuntimeStatus = session?.messages?.length
    ? 'success'
    : 'unknown'
  if (stopped) status = 'stopped'
  else if (failure || messageError || (stepError && !recovered))
    status = 'error'
  const errorMessage =
    stopped || recovered
      ? undefined
      : failure || extractTraceErrorMessage(fallbackTrace)
  return { status, runtimeEvents, recovered, errorMessage }
}

export function extractSessionStatus(
  session: AgentSession | undefined,
): AgentSessionRuntimeStatus {
  return sessionOutcome(session).status
}

export function buildSessionErrorSummary(
  session: AgentSession | undefined,
  fallbackTrace?: AgentTraceItem[],
): string | undefined {
  return sessionOutcome(session, fallbackTrace).errorMessage
}
