/**
 * Adapted from the shadcn/ui Base Stack Trace example (MIT).
 * https://ui.shadcn.com/docs/ai-elements/base/stack-trace
 *
 * A run may have no call stack. Only keep recognizable frame coordinates,
 * never source snippets, absolute paths, URLs or exception arguments.
 */
import type { TraceSpanViewModel } from './trace-types'

export interface TraceFrame {
  name?: string
  file: string
  lineNumber: string
  column?: string
  internal: boolean
}

const failureTypes = {
  TimeoutError: 'timeout',
  ReadTimeout: 'timeout',
  ConnectTimeout: 'timeout',
  ETIMEDOUT: 'timeout',
  RateLimitError: 'limit',
  PermissionError: 'permission',
  PermissionDeniedError: 'permission',
  AuthenticationError: 'permission',
  ValidationError: 'inputs',
  TypeError: 'inputs',
  ValueError: 'inputs',
  KeyError: 'inputs',
  SyntaxError: 'syntax',
  ConnectionError: 'connection',
  ConnectionRefusedError: 'connection',
  ECONNREFUSED: 'connection',
} as const

function parseFrame(line: string): TraceFrame | undefined {
  // The official Node format and Python's File "...", line N, in function.
  const match = line.match(
    /^at (?:async )?([\w.$<>-]{1,96}) \(([^()\r\n]+):(\d{1,9}):(\d{1,9})\)$/,
  )
  const python = match
    ? undefined
    : line.match(/^File "([^"]+)", line (\d{1,9})(?:, in ([\w.<>-]{1,96}))?$/)
  const path = match?.[2] ?? python?.[1]
  const name = match?.[1] ?? python?.[3]
  const lineNumber = match?.[3] ?? python?.[2]
  if (!path || !lineNumber || /[?&#@]|:\/\//.test(path)) return
  const file = path.split(/[/\\]/).at(-1)
  if (
    !file ||
    !(
      /^[\w.-]{1,96}\.(?:[cm]?[jt]sx?|pyw?)$/.test(file) ||
      (path.startsWith('node:internal/') && /^[\w.-]{1,96}$/.test(file))
    )
  )
    return
  if (
    /token|secret|password|(?:api|auth)[_-]?key|sk-[a-z0-9]{8}/i.test(
      file + (name ?? ''),
    )
  )
    return
  return {
    name,
    file,
    lineNumber,
    column: match?.[4],
    internal:
      path.startsWith('node:') ||
      /(^|[/\\])(node_modules|site-packages|dist-packages)[/\\]/.test(path),
  }
}

export function parseTraceDiagnostic(stack: string, code?: string) {
  // Bound processing even for a very large tool error. Never parse inputs or outputs as code.
  const lines = stack.slice(0, 32768).split('\n', 129)
  const frames: TraceFrame[] = []
  for (const raw of lines.slice(0, 128)) {
    if (raw.length > 1024) continue
    const frame = parseFrame(raw.trim())
    if (frame) frames.push(frame)
  }
  const python = lines[0]?.trim() === 'Traceback (most recent call last):'
  const header = (
    python ? lines.findLast((line) => line.trim()) : lines[0]
  )?.trim()
  const reported = header
    ?.match(/^([\w.]{1,64})(?::|$)/)?.[1]
    ?.split('.')
    .at(-1)
  const type = [code, reported].find(
    (value): value is keyof typeof failureTypes =>
      !!value && Object.hasOwn(failureTypes, value),
  )
  return {
    type,
    reason: type && failureTypes[type],
    frames,
    truncated: stack.length > 32768 || lines.length > 128,
  }
}

export function traceAdvice(span: TraceSpanViewModel) {
  if (span.diagnostic?.reason) return span.diagnostic.reason
  // A display name (including a user-renamed node) is not authoritative.
  if (span.kind === 'tool' && span.parentId && span.confidence === 'derived')
    return 'tool'
  switch (span.componentType) {
    case 'Retrieval':
      return 'retrieval'
    case 'Tool':
    case 'Invoke':
    case 'Email':
      return 'tool'
    case 'Agent':
    case 'Generate':
      return 'model'
    default:
      return 'general'
  }
}
