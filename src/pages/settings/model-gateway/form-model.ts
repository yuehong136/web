import {
  GATEWAY_QUOTA_UNITS,
  GATEWAY_QUOTA_WINDOWS,
  type GatewayQuota,
  type GatewayQuotaWindow,
  type GatewayRateLimits,
} from '@/api/model-gateway'

/** Limit inputs are kept as text so an empty field can mean "unlimited". */
export interface LimitDraft {
  rpm: string
  tpm: string
  parallel: string
  ipm?: string
}

/**
 * For each window an amount of tokens and an amount of dollars, as text; an
 * empty one means no quota of that kind for the window.
 */
export type QuotaDraft = Record<
  GatewayQuotaWindow,
  { tokens: string; usd: string; image_usd?: string }
>

/** Aliases share the data plane's name rule. */
export const ALIAS_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:/@-]{0,127}$/
const MAX_RATE_LIMIT = 2_000_000_000
const MAX_TOKEN_QUOTA = 9_000_000_000_000_000
const MAX_BUDGET_USD = 1_000_000

const text = (value: number | null | undefined) =>
  value === null || value === undefined ? '' : String(value)

export const emptyLimitDraft = (): LimitDraft => ({
  rpm: '',
  tpm: '',
  parallel: '',
})

export const limitDraftOf = (limits: GatewayRateLimits): LimitDraft => ({
  rpm: text(limits.rpm_limit),
  tpm: text(limits.tpm_limit),
  parallel: text(limits.max_parallel_requests),
})

export function quotaDraftOf(quotas: readonly GatewayQuota[]): QuotaDraft {
  const draft: QuotaDraft = {
    '5h': { tokens: '', usd: '' },
    day: { tokens: '', usd: '' },
    week: { tokens: '', usd: '' },
    month: { tokens: '', usd: '' },
  }
  for (const quota of quotas)
    draft[quota.window][quota.unit] = String(quota.limit)
  return draft
}

/** Whether any limit or quota is set (the limits section then starts open). */
export const hasLimits = (limits: LimitDraft, quota: QuotaDraft) =>
  [
    limits.rpm,
    limits.tpm,
    limits.parallel,
    limits.ipm ?? '',
    ...Object.values(quota).flatMap((amounts) => Object.values(amounts)),
  ].some((value) => value.trim())

/**
 * An empty field is `null` (unlimited), a positive integer is that number,
 * and anything else is `undefined`, which callers treat as invalid.
 */
export function parsePositiveInteger(
  value: string,
  max: number = MAX_RATE_LIMIT,
): number | null | undefined {
  const trimmed = value.trim()
  if (!trimmed) return null
  if (!/^[1-9]\d{0,15}$/.test(trimmed)) return undefined
  const parsed = Number(trimmed)
  return parsed <= max ? parsed : undefined
}

/** The three rate limits, or `null` when any field is invalid. */
export function parseLimits(draft: LimitDraft): GatewayRateLimits | null {
  const rpm = parsePositiveInteger(draft.rpm)
  const tpm = parsePositiveInteger(draft.tpm)
  const parallel = parsePositiveInteger(draft.parallel)
  if (rpm === undefined || tpm === undefined || parallel === undefined)
    return null
  return { rpm_limit: rpm, tpm_limit: tpm, max_parallel_requests: parallel }
}

/**
 * An amount of dollars: empty is `null`, a positive amount with at most six
 * decimals is that number, and anything else is `undefined`.
 */
export function parseBudget(value: string): number | null | undefined {
  const trimmed = value.trim()
  if (!trimmed) return null
  if (!/^(\d{1,7}(\.\d{1,6})?|\.\d{1,6})$/.test(trimmed)) return undefined
  const parsed = Number(trimmed)
  return parsed > 0 && parsed <= MAX_BUDGET_USD ? parsed : undefined
}

/**
 * The quotas to send, shortest window first and tokens before dollars: one
 * for every amount given, none for an empty one. `null` when an amount of
 * tokens is not a positive whole number or an amount of dollars is not a
 * positive one.
 */
export function parseQuota(draft: QuotaDraft): GatewayQuota[] | null {
  const quotas: GatewayQuota[] = []
  for (const window of GATEWAY_QUOTA_WINDOWS) {
    for (const unit of GATEWAY_QUOTA_UNITS) {
      const limit =
        unit === 'tokens'
          ? parsePositiveInteger(draft[window].tokens, MAX_TOKEN_QUOTA)
          : parseBudget(draft[window].usd)
      if (limit === undefined) return null
      if (limit !== null) quotas.push({ window, unit, limit })
    }
    if (window === 'day') {
      const limit = parseBudget(draft.day.image_usd ?? '')
      if (limit === undefined) return null
      if (limit !== null) quotas.push({ window, unit: 'image_usd', limit })
    }
  }
  return quotas
}

/** `datetime-local` value for an ISO instant, in the browser's time zone. */
export function toLocalInputValue(iso: string | null): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (part: number) => String(part).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/**
 * ISO instant for a `datetime-local` value: `null` when empty, `undefined`
 * when it is not a date or not in the future.
 */
export function parseExpiry(
  value: string,
  now: number = Date.now(),
): string | null | undefined {
  if (!value.trim()) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime()) || date.getTime() <= now) return undefined
  return date.toISOString()
}

export const EXPIRY_PRESETS = ['never', '30', '90', '365', 'custom'] as const
export type ExpiryPreset = (typeof EXPIRY_PRESETS)[number]

export interface ExpiryDraft {
  preset: ExpiryPreset
  /** `datetime-local` value, used by the custom preset. */
  custom: string
}

/** A stored expiry opens as a custom date; none opens as "never". */
export const expiryDraftOf = (expiresAt: string | null): ExpiryDraft => {
  const custom = toLocalInputValue(expiresAt)
  return custom ? { preset: 'custom', custom } : { preset: 'never', custom: '' }
}

/** The end of the local day N days from now. */
export function presetExpiry(days: number, now: number = Date.now()): Date {
  const date = new Date(now)
  date.setDate(date.getDate() + days)
  date.setHours(23, 59, 0, 0)
  return date
}

/**
 * The expiry to send: an ISO instant, `null` for never, or `undefined` when
 * the custom value is missing, malformed or not in the future.
 */
export function parseExpiryDraft(
  draft: ExpiryDraft,
  now: number = Date.now(),
): string | null | undefined {
  if (draft.preset === 'never') return null
  if (draft.preset === 'custom')
    return draft.custom.trim() ? parseExpiry(draft.custom, now) : undefined
  return presetExpiry(Number(draft.preset), now).toISOString()
}
