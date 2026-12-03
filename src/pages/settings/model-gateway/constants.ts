import type { GatewayKey, GatewayLog } from '@/api/model-gateway'

export const GATEWAY_TABS = ['overview', 'models', 'keys', 'logs'] as const
export type GatewayTab = (typeof GATEWAY_TABS)[number]

export const parseTab = (value: string | null): GatewayTab =>
  GATEWAY_TABS.find((tab) => tab === value) ?? 'overview'

/** Search parameters of the request log filters, shared by links into it. */
export const LOG_PARAMS = {
  range: 'range',
  key: 'key',
  model: 'model',
  outcome: 'outcome',
  status: 'status',
  endUser: 'user',
  client: 'client',
  session: 'session',
  view: 'view',
  page: 'page',
} as const

/** The request log by call, or summed up by client session. */
export const LOG_VIEWS = ['calls', 'sessions'] as const
export type LogView = (typeof LOG_VIEWS)[number]

/** On the models tab, `1` opens the model routes. */
export const ROUTES_PARAM = 'routes'
/** `websearch=1` opens the search service of the models tab. */
export const WEB_SEARCH_PARAM = 'websearch'

/** Moves to a tab, optionally with that tab's search parameters. */
export type GatewayNavigate = (
  tab: GatewayTab,
  params?: Record<string, string>,
) => void

/** What the key form sheet was opened for. */
export type KeyFormRequest =
  { mode: 'create' } | { mode: 'edit'; key: GatewayKey }

/** The row shown in the right-hand detail panel. */
export type GatewaySelection =
  { kind: 'key'; id: string } | { kind: 'log'; log: GatewayLog }
