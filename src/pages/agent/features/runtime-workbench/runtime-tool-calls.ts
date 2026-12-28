import type { INodeData, INodeEvent } from '../../hooks/use-node-loading'

// Historic traces have only the function name. An explicit type (including
// MCP) takes precedence over a coincidentally matching function name.
export function isQueritSearch(name: unknown, type?: unknown): boolean {
  const value = typeof type === 'string' && type.trim() ? type : name
  return (
    typeof value === 'string' &&
    /^querit(?:_?search)?(?:_\d+)?$/i.test(value.trim())
  )
}

/**
 * A tool an Agent step calls, read from the run's `tool_call` and
 * `tool_result` events. The first arrives when the tool starts and the second
 * when it ends, under one `call_id`, so a row can say what is being waited
 * for while it is waited for.
 */
export interface RuntimeToolCall {
  callId: string
  /** The canvas step that made the call. */
  componentId?: string
  /** The function name the model called. */
  tool: string
  /** The kind of tool: a canvas operator name, or `MCP`. */
  toolType?: string
  /** `abort`: the run ended before the call's result arrived. */
  status: 'running' | 'completed' | 'failed' | 'abort'
  /** When this client saw the call start, by its own clock. */
  startedAt?: number
  durationMs?: number
  /** The model's arguments, for whoever builds the Agent. */
  args?: unknown
  argsTruncated?: boolean
  error?: string
  errorCode?: string
  expectedOutput?: RuntimeToolExpectedOutput
  files: RuntimeToolFile[]
}

/** What a call is about to make, so its place can be held. */
export interface RuntimeToolExpectedOutput {
  type: 'image'
  count: number
  /** Pixels, when the request fixes the size. */
  width?: number
  height?: number
}

/** A file a call made; an image is shown as soon as the call ends. */
export interface RuntimeToolFile {
  id?: string
  name: string
  url: string
  mimeType?: string
}

export const isRuntimeToolEvent = (event: string) =>
  event === 'tool_call' || event === 'tool_result'

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

const text = (value: unknown) =>
  typeof value === 'string' && value ? value : undefined

const SIZE = /^([1-9]\d*)x([1-9]\d*)$/
// A place is held for a handful of images, whatever a frame claims.
const MAX_EXPECTED_IMAGES = 8

function expectedOutput(value: unknown): RuntimeToolExpectedOutput | undefined {
  if (!isRecord(value) || value.type !== 'image') return
  const count =
    typeof value.count === 'number' && Number.isInteger(value.count)
      ? Math.min(Math.max(value.count, 1), MAX_EXPECTED_IMAGES)
      : 1
  const size = typeof value.size === 'string' ? SIZE.exec(value.size) : null
  return {
    type: 'image',
    count,
    ...(size && { width: Number(size[1]), height: Number(size[2]) }),
  }
}

function files(value: unknown): RuntimeToolFile[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((file) => {
    if (!isRecord(file)) return []
    const url = text(file.url)
    if (!url) return []
    return [
      {
        id: text(file.id),
        name: text(file.name) ?? '',
        url,
        mimeType: text(file.mime_type),
      },
    ]
  })
}

/** The calls of a step, or of a whole answer, in the order they started. */
export function buildRuntimeToolCalls(
  events: INodeEvent[] = [],
  running = false,
): RuntimeToolCall[] {
  const calls = new Map<string, RuntimeToolCall>()
  for (const { event, data } of events) {
    if (!isRuntimeToolEvent(event)) continue
    const callId = text(data.call_id)
    if (!callId) continue
    const call: RuntimeToolCall = calls.get(callId) ?? {
      callId,
      tool: '',
      status: 'running',
      files: [],
    }
    call.componentId = text(data.component_id) ?? call.componentId
    call.tool = text(data.tool) ?? call.tool
    call.toolType = text(data.tool_type) ?? call.toolType
    if (event === 'tool_call') {
      call.startedAt =
        typeof data.received_at === 'number' ? data.received_at : undefined
      call.args = data.args
      call.argsTruncated = data.args_truncated === true
      call.expectedOutput = expectedOutput(data.expected_output)
    } else {
      call.status = data.status === 'failed' ? 'failed' : 'completed'
      call.durationMs =
        typeof data.duration_ms === 'number' ? data.duration_ms : undefined
      call.error = text(data.error)
      call.errorCode = text(data.error_code)
      call.files = files(data.files)
    }
    calls.set(callId, call)
  }
  return [...calls.values()].map((call) =>
    call.status === 'running' && !running ? { ...call, status: 'abort' } : call,
  )
}

// What a reader of a published Agent keeps of a tool event: which tool, its
// state, how long it took, the place to hold and the files it made. Arguments
// and the provider's error are the builder's; the server already withholds
// them from a published run, and this holds for every other reader's surface.
const READER_FIELDS = [
  'received_at',
  'call_id',
  'component_id',
  'tool',
  'tool_type',
  'status',
  'duration_ms',
  'error_code',
  'expected_output',
  'files',
] as const

export function readerToolEvent({ event, data }: INodeEvent): INodeEvent {
  const kept: Record<string, unknown> = {}
  for (const field of READER_FIELDS)
    if (data[field] !== undefined) kept[field] = data[field]
  return { event, data: kept as INodeData }
}

/** The call a run is waiting on right now, when there is exactly one. */
export function activeRuntimeToolCall(calls: RuntimeToolCall[]) {
  const running = calls.filter((call) => call.status === 'running')
  return running.length === 1 ? running[0] : undefined
}
