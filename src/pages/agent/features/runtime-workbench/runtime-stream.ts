import { assertSSEResponse, readSSEStream } from '@/lib/streaming'
import { isAgentTaskCancellation } from '../../adapters/session'
import { AgentRuntimeStatus } from './types'
import { normalizeRuntimeEvent, type NormalizedRuntimeEvent } from './utils'

export const createLocalRuntimeMessageId = (prefix: string) =>
  `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

// The REST routes report a cancelled Canvas as an explicit error. Older
// Canvas streams can expose its terminal outputs field directly. A message
// containing the same words is ordinary user-visible text.
function isTaskStopped({ event, data, errorMessage }: NormalizedRuntimeEvent) {
  if (event === 'error') return isAgentTaskCancellation(errorMessage)
  return (
    event === 'workflow_finished' &&
    !errorMessage &&
    typeof data === 'object' &&
    data !== null &&
    'outputs' in data &&
    isAgentTaskCancellation(data.outputs)
  )
}

/**
 * The fetch signal belongs to the caller. Stopping this reader after a
 * definitive server failure must leave that caller's stop action untouched.
 */
export async function consumeRuntimeStream(
  response: Response,
  onEvent: (event: unknown) => void,
  onLegacyDone?: () => void,
  signal?: AbortSignal,
) {
  await assertSSEResponse(response)
  await readSSEStream(response, {
    onEvent,
    acceptLegacyDataFrames: true,
    onLegacyDone,
    signal,
  })
}

/**
 * Some Agent endpoints close after the persisted business events. Others
 * append [DONE]. An answer can be followed by a form in the same stream.
 */
export async function consumeRuntimeRun(
  response: Response,
  {
    isActive,
    sessionId,
    signal,
    onEvent,
  }: {
    isActive: () => boolean
    sessionId?: string | null
    signal?: AbortSignal
    /** Apply the event to this run and report a terminal failure. */
    onEvent: (event: NormalizedRuntimeEvent) => boolean
  },
): Promise<AgentRuntimeStatus> {
  const reader = new AbortController()
  const stopReading = () => reader.abort()
  if (signal?.aborted) stopReading()
  else signal?.addEventListener('abort', stopReading, { once: true })
  let accepted = false
  let foreign = false
  let completed = false
  let waiting = false
  let terminal:
    AgentRuntimeStatus.ERROR | AgentRuntimeStatus.STOPPED | undefined
  let expectedSession = sessionId
  try {
    await consumeRuntimeStream(
      response,
      (raw) => {
        if (reader.signal.aborted || !isActive()) return
        const event = normalizeRuntimeEvent(raw)
        if (
          expectedSession &&
          event.sessionId &&
          event.sessionId !== expectedSession
        ) {
          foreign = true
          return
        }
        if (
          !event.event &&
          !event.errorMessage &&
          !event.messageId &&
          !event.taskId &&
          !event.sessionId
        )
          return
        expectedSession ||= event.sessionId
        accepted = true
        try {
          if (isTaskStopped(event)) terminal = AgentRuntimeStatus.STOPPED
          else if (onEvent(event)) terminal = AgentRuntimeStatus.ERROR
        } catch (error) {
          stopReading()
          throw error
        }
        if (terminal) {
          stopReading()
          return
        }
        waiting ||= event.event === 'user_inputs'
        completed ||=
          event.event === 'message_end' || event.event === 'workflow_finished'
      },
      () => {
        completed = true
      },
      reader.signal,
    )
  } catch (error) {
    // A broken connection after receiving data uses the same evidence as EOF.
    // Setup and event handler errors still belong to the calling surface.
    if (
      !terminal &&
      (!isActive() || (!accepted && !completed) || reader.signal.aborted)
    )
      throw error
  } finally {
    signal?.removeEventListener('abort', stopReading)
  }
  if (signal?.aborted) return AgentRuntimeStatus.STOPPED
  if (terminal) return terminal
  if (foreign && !accepted) throw new Error('Foreign session stream')
  if (waiting) return AgentRuntimeStatus.WAITING_INPUT
  return completed ? AgentRuntimeStatus.SUCCESS : AgentRuntimeStatus.INTERRUPTED
}
