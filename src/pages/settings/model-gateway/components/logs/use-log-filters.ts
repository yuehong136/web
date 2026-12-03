import { useSearchParams } from 'react-router-dom'
import {
  GATEWAY_WINDOWS,
  type GatewayLogOutcome,
  type GatewayLogQuery,
  type GatewaySessionQuery,
  type GatewayWindow,
} from '@/api/model-gateway'
import { LOG_PARAMS, LOG_VIEWS, type LogView } from '../../constants'

export const LOG_PAGE_SIZE = 20
const MINUTE = 60_000

export interface LogFilters {
  range: GatewayWindow
  keyId: string | null
  model: string | null
  outcome: GatewayLogOutcome | null
  statusCode: number | null
  endUser: string | null
  /** A client as logged, e.g. `Claude Code`. */
  client: string | null
  /** One session of a client. */
  sessionId: string | null
  /** Each call, or the calls of a session summed up. */
  view: LogView
  page: number
}

export type LogFilterPatch = Partial<Omit<LogFilters, 'page'>>

const readRange = (value: string | null): GatewayWindow =>
  GATEWAY_WINDOWS.find((days) => String(days) === value) ?? 1

const readOutcome = (value: string | null): GatewayLogOutcome | null =>
  value === 'success' || value === 'error' ? value : null

const readStatus = (value: string | null): number | null => {
  const code = Number(value)
  return Number.isInteger(code) && code >= 100 && code <= 599 ? code : null
}

const readView = (value: string | null): LogView =>
  LOG_VIEWS.find((view) => view === value) ?? 'calls'

export function readLogFilters(params: URLSearchParams): LogFilters {
  const page = Number(params.get(LOG_PARAMS.page))
  return {
    range: readRange(params.get(LOG_PARAMS.range)),
    keyId: params.get(LOG_PARAMS.key) || null,
    model: params.get(LOG_PARAMS.model) || null,
    outcome: readOutcome(params.get(LOG_PARAMS.outcome)),
    statusCode: readStatus(params.get(LOG_PARAMS.status)),
    endUser: params.get(LOG_PARAMS.endUser) || null,
    client: params.get(LOG_PARAMS.client) || null,
    sessionId: params.get(LOG_PARAMS.session) || null,
    view: readView(params.get(LOG_PARAMS.view)),
    page: Number.isInteger(page) && page > 1 ? page : 1,
  }
}

/**
 * The query for a filter set. The window start is rounded down to the minute
 * so re-renders keep the same query key.
 */
export function logQueryOf(
  filters: LogFilters,
  now: number = Date.now(),
): GatewayLogQuery {
  const start = Math.floor(now / MINUTE) * MINUTE - filters.range * 86_400_000
  return {
    page: filters.page,
    page_size: LOG_PAGE_SIZE,
    start: new Date(start).toISOString(),
    ...(filters.keyId ? { key_id: filters.keyId } : {}),
    ...(filters.model ? { model: filters.model } : {}),
    ...(filters.outcome ? { outcome: filters.outcome } : {}),
    ...(filters.statusCode ? { status_code: filters.statusCode } : {}),
    ...(filters.endUser ? { end_user: filters.endUser } : {}),
    ...(filters.client ? { client: filters.client } : {}),
    ...(filters.sessionId ? { session_id: filters.sessionId } : {}),
  }
}

/** The sessions of the same window; only the filters a session has apply. */
export function sessionQueryOf(
  filters: LogFilters,
  now: number = Date.now(),
): GatewaySessionQuery {
  const { page, page_size, start, key_id, client } = logQueryOf(filters, now)
  return {
    page,
    page_size,
    start,
    ...(key_id ? { key_id } : {}),
    ...(client ? { client } : {}),
  }
}

/**
 * Request log filters kept in the URL, so a filtered view can be shared.
 * Changing a filter returns to the first page.
 */
export function useLogFilters() {
  const [params, setParams] = useSearchParams()
  const filters = readLogFilters(params)

  const write = (patch: Record<string, string | null>) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        for (const [name, value] of Object.entries(patch)) {
          if (value === null || value === '') next.delete(name)
          else next.set(name, value)
        }
        return next
      },
      { replace: true },
    )

  const setFilters = (patch: LogFilterPatch) => {
    const values: Record<string, string | null> = { [LOG_PARAMS.page]: null }
    if ('range' in patch)
      values[LOG_PARAMS.range] =
        patch.range === undefined ? null : String(patch.range)
    if ('keyId' in patch) values[LOG_PARAMS.key] = patch.keyId ?? null
    if ('model' in patch) values[LOG_PARAMS.model] = patch.model ?? null
    if ('outcome' in patch) values[LOG_PARAMS.outcome] = patch.outcome ?? null
    if ('statusCode' in patch)
      values[LOG_PARAMS.status] = patch.statusCode
        ? String(patch.statusCode)
        : null
    if ('endUser' in patch) values[LOG_PARAMS.endUser] = patch.endUser ?? null
    if ('client' in patch) values[LOG_PARAMS.client] = patch.client ?? null
    if ('sessionId' in patch)
      values[LOG_PARAMS.session] = patch.sessionId ?? null
    if ('view' in patch)
      values[LOG_PARAMS.view] = patch.view === 'sessions' ? 'sessions' : null
    write(values)
  }

  const setPage = (page: number) =>
    write({ [LOG_PARAMS.page]: page > 1 ? String(page) : null })

  return { filters, setFilters, setPage }
}
