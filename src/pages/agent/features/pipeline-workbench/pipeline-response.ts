import { APIError } from '@/api/client-types'
import { responseError } from '@/api/response-error'

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

/** Only a complete queue acknowledgement grants a task ID for logs and cancellation. */
export async function resolvePipelineRunMessageId(
  response: Response,
  signal?: AbortSignal,
): Promise<string> {
  const type = response.headers
    .get('content-type')
    ?.split(';')[0]
    ?.trim()
    .toLowerCase()
  const invalid = () =>
    new APIError(
      response.status,
      'INVALID_RECEIPT',
      'Invalid pipeline acknowledgement',
    )
  if (signal?.aborted || type !== 'application/json') {
    await response.body?.cancel()
    signal?.throwIfAborted()
    throw invalid()
  }
  const body: unknown = await response.json()
  signal?.throwIfAborted()
  if (
    !response.ok ||
    (isRecord(body) && typeof body.retcode === 'number' && body.retcode !== 0)
  )
    throw responseError(response.status, body, 'Pipeline request failed')
  if (
    !isRecord(body) ||
    Object.keys(body).length !== 3 ||
    body.retcode !== 0 ||
    typeof body.retmsg !== 'string' ||
    !isRecord(body.data) ||
    Object.keys(body.data).length !== 1 ||
    typeof body.data.message_id !== 'string' ||
    !body.data.message_id.trim() ||
    body.data.message_id !== body.data.message_id.trim()
  )
    throw invalid()
  return body.data.message_id
}
