import { APIError } from '@/api/client-types'
import { responseError } from '@/api/response-error'
import { readSSEStream } from '@/lib/streaming'

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

export function extractMessageIdFromPayload(payload: unknown) {
  if (!isRecord(payload)) return
  const data = isRecord(payload.data) ? payload.data : undefined
  for (const id of [payload.message_id, data?.message_id]) {
    if (typeof id === 'string' && id.trim()) return id.trim()
  }
  return undefined
}

function checkFrame(frame: unknown, status: number) {
  if (!isRecord(frame))
    throw new APIError(status, 'INVALID_STREAM', 'Invalid acknowledgement')
  const nested = isRecord(frame.data) ? frame.data : undefined
  for (const item of [frame, nested]) {
    if (!item) continue
    const state = String(item.status || item.event || '').toLowerCase()
    const failed =
      ['error', 'fail', 'failed'].includes(state) ||
      item.event === 'error' ||
      item.data === false ||
      item.error ||
      item.error_code ||
      [item.code, item.retcode].some((code) => code !== undefined && code !== 0)
    if (
      ['cancelled', 'canceled', 'stopped'].includes(state) ||
      (failed &&
        [item.message, item.retmsg, item.error].includes(
          'Task has been canceled',
        )) ||
      (frame.event === 'workflow_finished' &&
        item.outputs === 'Task has been canceled')
    ) {
      throw new DOMException('Task cancelled', 'AbortError')
    }
    if (failed) throw responseError(status, item, 'Pipeline request failed')
  }
  return frame
}

interface PipelineResponseOptions {
  signal: AbortSignal
  onMessageId: (id: string) => void
}

/**
 * With an observer, publish the first usable ID immediately for cancellation,
 * but keep the workbench awaiting the tail. ID-only consumers retain the
 * original early resolution while the same reader drains through [DONE].
 */
export async function resolvePipelineRunMessageId(
  response: Response,
  options?: PipelineResponseOptions,
): Promise<string | undefined> {
  const { signal } = options ?? {}
  if (signal?.aborted) {
    await response.body?.cancel()
    signal.throwIfAborted()
  }
  const type = response.headers.get('content-type')?.toLowerCase() || ''
  if (type.includes('json')) {
    const body: unknown = await response.json()
    signal?.throwIfAborted()
    if (!response.ok)
      throw responseError(response.status, body, response.statusText)
    const id = extractMessageIdFromPayload(checkFrame(body, response.status))
    if (id) options?.onMessageId(id)
    return id
  }
  if (!response.ok) {
    await response.body?.cancel()
    throw responseError(response.status, null, response.statusText)
  }

  const reader = new AbortController()
  let first: string | undefined
  let complete = false
  return new Promise((resolve, reject) => {
    readSSEStream(response, {
      signal: signal ? AbortSignal.any([signal, reader.signal]) : reader.signal,
      acceptLegacyDataFrames: true,
      onLegacyDone: () => {
        complete = true
      },
      onParseError: (_, error) => {
        reader.abort()
        throw error
      },
      onEvent: (event) => {
        try {
          const frame = checkFrame(event, response.status)
          if (!first) {
            first = extractMessageIdFromPayload(frame)
            if (first) {
              if (options) options.onMessageId(first)
              else resolve(first)
            }
          }
          complete ||=
            frame.data === true ||
            frame.event === 'workflow_finished' ||
            frame.event === 'message_end'
        } catch (error) {
          reader.abort()
          throw error
        }
      },
    }).then(() => {
      if (signal?.aborted) reject(signal.reason)
      else if (!complete)
        reject(
          new APIError(
            response.status,
            'INCOMPLETE_STREAM',
            'Missing terminal event',
          ),
        )
      else resolve(first)
    }, reject)
  })
}
