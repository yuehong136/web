import type { TFunction } from 'i18next'
import { APIError } from '@/api/client'
import type {
  GatewayCatalogModel,
  GatewayKey,
  GatewayLog,
  GatewayOverview,
  GatewayQuotaUse,
  GatewayRateLimits,
} from '@/api/model-gateway'
import { formatDate } from '@/lib/utils'
import { getCurrentLanguage } from '@/locales/i18n'

export const PREFIX = 'settings.modelGateway'

export const formatCount = (value: number): string =>
  new Intl.NumberFormat(getCurrentLanguage()).format(value)

/**
 * US dollars with as many decimals as the amount needs: "$12.35", "$0.0042",
 * "$0.000007". Costs of single calls are far below a cent.
 */
export function formatCost(usd: number): string {
  const digits = usd !== 0 && Math.abs(usd) < 0.01 ? 6 : usd < 1 ? 4 : 2
  return new Intl.NumberFormat(getCurrentLanguage(), {
    style: 'currency',
    currency: 'USD',
    currencyDisplay: 'narrowSymbol',
    minimumFractionDigits: 2,
    maximumFractionDigits: digits,
  }).format(usd)
}

/** 42,800,000 → "42.8M" (or the locale's own compact form). */
export const formatCompact = (value: number): string =>
  new Intl.NumberFormat(getCurrentLanguage(), {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(value)

export const formatPercent = (ratio: number, digits = 1): string =>
  new Intl.NumberFormat(getCurrentLanguage(), {
    style: 'percent',
    maximumFractionDigits: digits,
  }).format(ratio)

/** "+12%" / "-3%": a change with its sign. */
export const formatChange = (ratio: number): string =>
  new Intl.NumberFormat(getCurrentLanguage(), {
    style: 'percent',
    maximumFractionDigits: 0,
    signDisplay: 'exceptZero',
  }).format(ratio)

export const formatInstant = (value: string | null): string | null =>
  value ? formatDate(value) : null

/** Durations are shown in the unit a reader would use for that magnitude. */
export const formatDuration = (milliseconds: number): string =>
  milliseconds < 1000
    ? `${formatCount(Math.round(milliseconds))} ms`
    : `${new Intl.NumberFormat(getCurrentLanguage(), { maximumFractionDigits: 1 }).format(milliseconds / 1000)} s`

const SPAN_UNITS = {
  second: 1000,
  minute: 60_000,
  hour: 3_600_000,
  day: 86_400_000,
} as const

/** A stretch of time in the largest unit that fits it: "42 sec", "1.6 min", "3.5 hr", and days from two days on. */
export function formatSpan(milliseconds: number): string {
  let unit: keyof typeof SPAN_UNITS = 'day'
  if (milliseconds < SPAN_UNITS.minute) unit = 'second'
  else if (milliseconds < SPAN_UNITS.hour) unit = 'minute'
  else if (milliseconds < 2 * SPAN_UNITS.day) unit = 'hour'
  const value = milliseconds / SPAN_UNITS[unit]
  return new Intl.NumberFormat(getCurrentLanguage(), {
    style: 'unit',
    unit,
    unitDisplay: 'short',
    maximumFractionDigits: value < 10 ? 1 : 0,
  }).format(value)
}

export type GatewayAction = 'model' | 'key' | 'catalog' | 'routes' | 'search'

/**
 * A fixed message key for a failed management request. The server's own
 * error text is never rendered; the status alone picks the message.
 */
export function gatewayErrorKey(error: unknown, action: GatewayAction): string {
  const status = error instanceof APIError ? error.status : 0
  const prefix = `${PREFIX}.errors`
  if (status === 409)
    return action === 'model' ? `${prefix}.aliasTaken` : `${prefix}.nameTaken`
  if (status === 404) return `${prefix}.gone`
  if (status === 422) return `${prefix}.invalid`
  if (status === 400) {
    if (action === 'key') return `${prefix}.invalidScope`
    // The one thing the server checks beyond the form: a rule's model exists.
    if (action === 'routes') return `${prefix}.routeTarget`
    // A search service saved without what it needs to be reached.
    if (action === 'search') return `${prefix}.searchIncomplete`
    return `${prefix}.invalid`
  }
  return `${prefix}.failed`
}

/** One line such as "60 req/min · 100,000 tokens/min", or `null` if unlimited. */
export function limitSummary(
  t: TFunction,
  limits: GatewayRateLimits,
): string | null {
  const parts: string[] = []
  if (limits.rpm_limit !== null)
    parts.push(
      t(`${PREFIX}.limits.rpmValue`, { value: formatCount(limits.rpm_limit) }),
    )
  if (limits.tpm_limit !== null)
    parts.push(
      t(`${PREFIX}.limits.tpmValue`, { value: formatCount(limits.tpm_limit) }),
    )
  if (limits.max_parallel_requests !== null)
    parts.push(
      t(`${PREFIX}.limits.parallelValue`, {
        value: formatCount(limits.max_parallel_requests),
      }),
    )
  return parts.length > 0 ? parts.join(' · ') : null
}

const KNOWN_CAPABILITIES = new Set([
  'chat',
  'embedding',
  'rerank',
  'image2text',
  'speech2text',
  'tts',
  'ocr',
  'image_generation',
  'video_generation',
])

/** A capability label; unknown protocol values are shown as they are. */
export const capabilityLabel = (t: TFunction, type: string): string =>
  KNOWN_CAPABILITIES.has(type) ? t(`${PREFIX}.capabilities.${type}`) : type

/** Why a model cannot be called, or `null` when it can. */
export function modelStateLabel(
  t: TFunction,
  model: GatewayCatalogModel,
): string | null {
  if (model.reason) return t(`${PREFIX}.states.${model.reason}`)
  if (model.state === 'closed') return t(`${PREFIX}.states.closed`)
  return null
}

/**
 * The data plane address. Without a public URL and on a wildcard listen
 * address, the page's own host with the listen port is the best guess.
 */
export function resolveBaseUrl(
  overview: Pick<GatewayOverview, 'base_url' | 'listen_port'> | undefined,
  location: Pick<Location, 'protocol' | 'hostname'> = window.location,
): string | null {
  if (!overview) return null
  if (overview.base_url) return overview.base_url
  return `${location.protocol}//${location.hostname}:${overview.listen_port}/v1`
}

/** Endpoint names as logged, with their route and label key. */
const ENDPOINTS: Record<string, { path: string; label: string }> = {
  'chat.completions': { path: 'POST /v1/chat/completions', label: 'chat' },
  embeddings: { path: 'POST /v1/embeddings', label: 'embeddings' },
  'images.generations': {
    path: 'POST /v1/images/generations',
    label: 'images',
  },
  'images.edits': { path: 'POST /v1/images/edits', label: 'imageEdits' },
  videos: { path: 'POST /v1/videos', label: 'videos' },
  'audio.transcriptions': {
    path: 'POST /v1/audio/transcriptions',
    label: 'transcriptions',
  },
  realtime: { path: 'WebSocket /v1/realtime', label: 'realtime' },
  'audio.speech': { path: 'POST /v1/audio/speech', label: 'speech' },
  messages: { path: 'POST /v1/messages', label: 'messages' },
  responses: { path: 'POST /v1/responses', label: 'responses' },
}

export const endpointPath = (endpoint: string): string =>
  ENDPOINTS[endpoint]?.path ?? endpoint

/** "Chat · Streamed" for a log row. */
export function endpointLabel(t: TFunction, log: GatewayLog): string {
  const known = ENDPOINTS[log.endpoint]
  const name = known ? t(`${PREFIX}.endpoints.${known.label}`) : log.endpoint
  return log.stream ? `${name} · ${t(`${PREFIX}.endpoints.stream`)}` : name
}

/** "Claude Code 2.1.334": the calling program and its version, or `null`. */
export const clientLabel = (
  log: Pick<GatewayLog, 'client' | 'client_version'>,
): string | null =>
  log.client ? [log.client, log.client_version].filter(Boolean).join(' ') : null

/**
 * The end of a long id, enough to tell sessions apart at a glance. The end and
 * not the start: Codex names its sessions by ids that begin with the time, so
 * every session begun in the same minute starts with the same characters.
 */
export const shortId = (id: string): string =>
  id.length > 10 ? `…${id.slice(-8)}` : id

/** How many web searches the gateway ran for a call's model; none for most calls. */
export function webSearches(log: Pick<GatewayLog, 'usage_details'>): number {
  const count = log.usage_details?.web_search_requests
  return typeof count === 'number' && count > 0 ? count : 0
}

/**
 * Who ran a call's web searches: the model's own service, with a search tool
 * of its own, or the gateway at the owner's search service. Calls logged
 * before the two were told apart were all the gateway's.
 */
export const webSearchesBy = (
  log: Pick<GatewayLog, 'usage_details'>,
): 'gateway' | 'service' =>
  log.usage_details?.web_search_by === 'service' ? 'service' : 'gateway'

/** The seconds of audio a transcription was charged for or a text made when read aloud; `null` where nothing counted them. */
export function audioSeconds(
  log: Pick<GatewayLog, 'usage_details'>,
): number | null {
  const seconds = log.usage_details?.audio_seconds
  return typeof seconds === 'number' ? seconds : null
}

/** The characters of the text a speech model was given to read; `null` for any other call. */
export function textCharacters(
  log: Pick<GatewayLog, 'usage_details'>,
): number | null {
  const characters = log.usage_details?.input_characters
  return typeof characters === 'number' ? characters : null
}

/** Whether what a speech model said was found to differ from the text it was given. */
export const spokeOtherwise = (
  log: Pick<GatewayLog, 'usage_details'>,
): boolean => log.usage_details?.verbatim === false

export const logFailed = (log: GatewayLog) =>
  log.error_type !== null || log.status_code >= 400

export type StatusTone = 'success' | 'warning' | 'error' | 'neutral'

/** 2xx success, 4xx caused by the caller or a limit, 5xx upstream/gateway. */
export function statusTone(statusCode: number): StatusTone {
  if (statusCode < 400) return 'success'
  if (statusCode < 500) return 'warning'
  return 'error'
}

const KNOWN_ERROR_CODES = new Set([
  'invalid_api_key',
  'api_key_disabled',
  'api_key_expired',
  'invalid_json',
  'missing_model',
  'model_endpoint_mismatch',
  'model_not_allowed',
  'model_not_found',
  'request_too_large',
  'rate_limit_exceeded',
  'concurrency_limit_exceeded',
  'insufficient_quota',
  'upstream_auth_error',
  'upstream_error',
  'upstream_unreachable',
  'model_unavailable',
  'upstream_timeout',
  'client_closed',
  'internal_error',
  'unsupported_session',
  'session_expired',
])

/** The machine-readable reason of a failed call, as recorded. */
export const errorCodeOf = (log: GatewayLog): string | null =>
  log.error_code ?? log.error_type

/** A fixed explanation for a known error code, or `null`. */
export function errorExplanation(t: TFunction, log: GatewayLog): string | null {
  const code = errorCodeOf(log)
  if (code && KNOWN_ERROR_CODES.has(code))
    return t(`${PREFIX}.errorCodes.${code}`)
  // Other upstream 4xx answers are passed through unchanged.
  if (log.status_code >= 400 && log.status_code < 500 && !code)
    return t(`${PREFIX}.errorCodes.upstream_4xx`)
  return null
}

const DAY = 86_400_000

/** Whole days until the expiry: negative once expired, `null` for never. */
export function daysLeft(key: Pick<GatewayKey, 'expires_at'>, now: number) {
  if (!key.expires_at) return null
  const at = new Date(key.expires_at).getTime()
  if (Number.isNaN(at)) return null
  return at <= now ? -1 : Math.floor((at - now) / DAY)
}

/** A quota's used share as a 0–100 percentage. */
export const quotaPercent = (quota: Pick<GatewayQuotaUse, 'limit' | 'used'>) =>
  quota.limit > 0 ? Math.min(100, (quota.used / quota.limit) * 100) : 0

/** An amount of a quota in its own unit: "18.6M" tokens, "$12.35". */
export const quotaAmount = (
  quota: Pick<GatewayQuotaUse, 'unit'>,
  amount: number,
) => (quota.unit !== 'tokens' ? formatCost(amount) : formatCompact(amount))

/**
 * The quota of a key that is nearest its end, which is the one a list has
 * room to show; `null` for a key without quotas.
 */
export function tightestQuota(
  key: Pick<GatewayKey, 'quotas'>,
): GatewayQuotaUse | null {
  return key.quotas.reduce<GatewayQuotaUse | null>(
    (tightest, quota) =>
      tightest === null || quotaPercent(quota) > quotaPercent(tightest)
        ? quota
        : tightest,
    null,
  )
}

/** "18.6M / 30M this week" or "$12.35 / $50.00 this week": the short form of where a quota stands. */
export const quotaText = (t: TFunction, quota: GatewayQuotaUse) =>
  t(
    `${PREFIX}.quota.usage.${quota.unit === 'image_usd' ? 'imageDay' : quota.window}`,
    {
      used: quotaAmount(quota, quota.used),
      quota: quotaAmount(quota, quota.limit),
    },
  )

/**
 * When a quota is full again: "resets in 2 h 17 min", or that its five-hour
 * window has not begun.
 */
export function quotaResetText(
  t: TFunction,
  quota: Pick<GatewayQuotaUse, 'resets_at'>,
  now: number = Date.now(),
): string {
  if (quota.resets_at === null) return t(`${PREFIX}.quota.notOpen`)
  const left = new Date(quota.resets_at).getTime() - now
  return t(`${PREFIX}.quota.resetsIn`, { wait: formatSpan(Math.max(left, 0)) })
}
