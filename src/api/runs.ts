import { STORAGE_KEYS } from '@/constants'
import type {
  ActionPage,
  CancelRun,
  CreateRun,
  EventPage,
  InteractionBinding,
  MessageBinding,
  Receipt,
  Rejection,
  Reservation,
  RunBinding,
  RunPage,
  RunResult,
  RunSnapshot,
  SubmitInteraction,
  TargetView,
  Ticket,
} from '@/lib/runs/contract.generated'
import { apiClient } from './client'
import { APIError } from './client-types'

/**
 * Reliable runs (`/api/v2/runs`). They answer only to a page of their own
 * site and refuse cookies, so every request goes to the origin of this page
 * and leaves its cookies out. The other APIs may live elsewhere.
 */
const ROOT = '/api/v2/runs'
/** A read that takes longer is lost, and asking again is always safe. */
const ANSWER_MS = 20_000

export type RunCommandBinding = MessageBinding | RunBinding | InteractionBinding
export type RunCommandBody = CreateRun | SubmitInteraction | CancelRun

function address(path: string, query: Record<string, unknown> = {}): string {
  const { protocol, origin } = globalThis.location
  if (!protocol.startsWith('http'))
    throw new APIError(0, 'RUNS_NOT_SERVED', 'No runs at this origin')
  const search = new URLSearchParams()
  for (const [name, value] of Object.entries(query))
    if (value !== undefined) search.set(name, String(value))
  const suffix = search.size ? `?${search.toString()}` : ''
  return `${origin}${ROOT}${path}${suffix}`
}

const isRejection = (body: unknown): body is Rejection => {
  const error = (body as Partial<Rejection> | null)?.error
  return typeof error === 'object' && typeof error?.code === 'string'
}

/** The stable code of a refusal, wherever it was read. */
export function refusal(status: number, body: unknown): APIError | null {
  if (!isRejection(body)) return null
  const { code, message, details } = body.error
  return new APIError(status, code, message, details)
}

/**
 * A server without these routes may still answer 200 with its start page, so
 * what comes back has to have the field that the caller is about to read.
 */
async function ask<T extends object>(
  field: keyof T & string,
  send: () => Promise<unknown>,
): Promise<T> {
  let body: unknown
  try {
    body = await send()
  } catch (error) {
    if (error instanceof APIError)
      throw refusal(error.status, error.details) ?? error
    throw error
  }
  if (typeof body !== 'object' || body === null || !(field in body))
    throw new APIError(200, 'INVALID_RESPONSE', 'Not an answer about runs')
  return body as T
}

const options = (signal?: AbortSignal, headers: Record<string, string> = {}) =>
  ({ credentials: 'omit', cache: 'no-store', signal, headers }) as const

const post = <T extends object>(
  field: keyof T & string,
  path: string,
  headers: Record<string, string>,
  body?: unknown,
  signal?: AbortSignal,
) =>
  ask<T>(field, () =>
    apiClient.post<unknown>(address(path), body, options(signal, headers)),
  )

const place = (id: string) => encodeURIComponent(id)

/**
 * What a page asks for by itself, without anybody pressing anything. A
 * session that has ended must not sign the whole page out then, because that
 * would take away what it shows.
 */
async function watch(
  path: string,
  query?: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<Response> {
  const token = localStorage.getItem(STORAGE_KEYS.AUTH_TOKEN)
  const response = await fetch(address(path, query), {
    ...options(signal),
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })
  if (response.ok) return response
  const body: unknown = await response.json().catch(() => null)
  throw (
    refusal(response.status, body) ??
    new APIError(response.status, 'HTTP_ERROR', `HTTP ${response.status}`)
  )
}

const look = <T extends object>(
  field: keyof T & string,
  path: string,
  signal?: AbortSignal,
  query?: Record<string, unknown>,
) =>
  ask<T>(field, async () => {
    const limit = AbortSignal.timeout(ANSWER_MS)
    const response = await watch(
      path,
      query,
      signal ? AbortSignal.any([signal, limit]) : limit,
    )
    // A body that is cut off is a lost connection, not a wrong answer.
    const text = await response.text()
    try {
      return JSON.parse(text) as unknown
    } catch {
      return null
    }
  })

export const runsAPI = {
  target: (agentId: string, signal?: AbortSignal) =>
    look<TargetView>('available', `/targets/${place(agentId)}`, signal),

  list: (
    agentId: string,
    page: { before?: string; limit?: number } = {},
    signal?: AbortSignal,
  ) => look<RunPage>('runs', '', signal, { agent_id: agentId, ...page }),

  get: async (runId: string, signal?: AbortSignal): Promise<RunSnapshot> => {
    const { run } = await look<RunResult>('run', `/${place(runId)}`, signal)
    if (!('last_event_seq' in run))
      throw new APIError(200, 'INVALID_RESPONSE', 'Not a snapshot')
    return run
  },

  actions: (runId: string, signal?: AbortSignal) =>
    look<ActionPage>('actions', `/${place(runId)}/actions`, signal),

  events: (runId: string, after: number, signal: AbortSignal) =>
    look<EventPage>('events', `/${place(runId)}/events`, signal, {
      after,
      limit: 200,
    }),

  stream: (runId: string, after: number, signal: AbortSignal) =>
    watch(`/${place(runId)}/stream`, { after }, signal),

  ticket: () => post<Ticket>('reservation', '/reservation-tickets', {}),

  reserve: (ticket: string, binding: RunCommandBinding) =>
    post<Reservation>(
      'request_ref',
      '/request-keys',
      { 'Idempotency-Key': ticket },
      binding,
    ),

  receipt: (requestRef: string, operation: Receipt['operation']) =>
    ask<Receipt>('next_action', () =>
      apiClient.get<unknown>(
        address('/receipt'),
        options(undefined, {
          'Run-Request-Ref': requestRef,
          'Run-Operation': operation,
        }),
      ),
    ),

  /** `path` is where the command goes, below the root. */
  deliver: (path: string, key: string, body: RunCommandBody) =>
    post<RunResult>('run', path, { 'Idempotency-Key': key }, body),
}
