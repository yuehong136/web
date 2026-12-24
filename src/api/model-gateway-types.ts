/**
 * What the model gateway's management API takes and returns. The routes
 * themselves are in `model-gateway.ts`, which exports these as well.
 */
/** Capabilities the gateway can serve today. */
export const GATEWAY_CAPABILITIES = [
  'chat',
  'embedding',
  'rerank',
  'image_generation',
  'video_generation',
  'speech2text',
  'tts',
] as const
export type GatewayCapability = (typeof GATEWAY_CAPABILITIES)[number]
export type GatewayModelState = 'callable' | 'closed' | 'unavailable'
export type GatewayUnavailableReason =
  'provider_not_supported' | 'endpoint_not_supported' | 'model_disabled'
export type GatewayKeyStatus = 'active' | 'disabled' | 'revoked'
/**
 * `5h` opens with a key's first call and closes five hours later, as coding
 * plans count; the others are UTC calendar periods (the week from Monday).
 */
export type GatewayQuotaWindow = '5h' | 'day' | 'week' | 'month'

/** Shortest first: the order the server lists them in. */
export const GATEWAY_QUOTA_WINDOWS: readonly GatewayQuotaWindow[] = [
  '5h',
  'day',
  'week',
  'month',
]

/** What a quota is counted in: tokens, or US dollars of what the calls cost. */
export type GatewayQuotaUnit = 'tokens' | 'usd' | 'image_usd'

/** These units apply to every window. The image budget is daily only. */
export const GATEWAY_QUOTA_UNITS = ['tokens', 'usd'] as const

/**
 * What a key may use in one window: `limit` tokens, or with the unit `usd`
 * that many dollars. A window holds at most one of each.
 */
export interface GatewayQuota {
  window: GatewayQuotaWindow
  unit: GatewayQuotaUnit
  limit: number
}

/** A quota with where it stands in its current window, in the quota's own unit. */
export interface GatewayQuotaUse extends GatewayQuota {
  used: number
  remaining: number
  /** `null` for a five-hour window no call has opened: it opens with the next one. */
  resets_at: string | null
}
export type GatewayUsageGroup = 'key' | 'model' | 'day' | 'end_user'
export type GatewayLogOutcome = 'success' | 'error'
/** Days covered by the overview window. */
export const GATEWAY_WINDOWS = [1, 7, 30] as const
export type GatewayWindow = (typeof GATEWAY_WINDOWS)[number]

/** `null` means unlimited. */
export interface GatewayRateLimits {
  rpm_limit: number | null
  tpm_limit: number | null
  max_parallel_requests: number | null
}

/** US dollars per token, under LiteLLM's field names. */
export interface GatewayPriceRates {
  input_cost_per_token: number
  output_cost_per_token: number
  /** `null` charges cached prompt tokens like any other prompt token. */
  cache_read_input_token_cost: number | null
}

/** The price calls of a model are charged at. */
export interface GatewayPricing extends Omit<
  GatewayPriceRates,
  'input_cost_per_token' | 'output_cost_per_token'
> {
  /** `null` for a model priced by the image or by time, which has no price per token. */
  input_cost_per_token: number | null
  output_cost_per_token: number | null
  /**
   * What an image token read or made is charged at, where the price lists
   * that apart from text; `null` charges it like any other token. Absent on
   * older backends.
   */
  input_cost_per_image_token?: number | null
  output_cost_per_image_token?: number | null
  /**
   * What a model priced by the image charges for an image it is given, and
   * for one it makes: the lowest and the highest of its steps, which go by
   * the size of the image. `null` or absent for a model priced by the token.
   */
  input_cost_per_image?: number | null
  output_cost_per_image?: [number, number] | null
  /** What speech costs: a second of audio heard, a token of it, a token spoken, a character read aloud. `null` where the price has no such rate. */
  cost_per_second?: number | null
  input_cost_per_audio_token?: number | null
  output_cost_per_audio_token?: number | null
  input_cost_per_character?: number | null
  /** The operator's own price, or LiteLLM's cost map. */
  source: 'custom' | 'litellm' | (string & {})
  /** Larger prompts are charged at other rates than the ones shown. */
  tiered: boolean
}

/** A registered model as the gateway sees it; there is no publish step. */
export interface GatewayCatalogModel extends GatewayRateLimits {
  model_id: string
  model_name: string
  provider: string
  instance_id: string
  instance_name: string
  model_types: string[]
  servable_types: GatewayCapability[]
  /** Reads images: registered as a vision model, or listed as one in the price table. */
  supports_vision: boolean
  /** `anthropic` models are called on /v1/messages only; absent on older backends. */
  protocol?: 'openai' | 'anthropic'
  /** Data plane endpoints the model can be called on, e.g. `chat.completions`, `responses`; absent on older backends. */
  endpoints?: string[]
  state: GatewayModelState
  reason: GatewayUnavailableReason | null
  /** The open switch; it follows `new_models_enabled` until set explicitly. */
  enabled: boolean
  enabled_by_default: boolean
  /** The primary name, always `names[0]`. */
  call_name: string
  /** Every name that reaches this model, primary first. */
  names: string[]
  alias: string | null
  preferred: boolean
  /** Another registered model has the same `model_name`. */
  shares_name: boolean
  /** Share of traffic among deployments of one order; absent on older servers. */
  weight?: number
  /** The lowest order is tried first; `null` comes after every ordered model. */
  order?: number | null
  /** Names this model serves together with other callable models. */
  pools?: GatewayPool[]
  /** The latest background health check; `null` while checks are off. */
  health?: GatewayModelHealth | null
  description: string | null
  requests_7d: number
  /** `null` when nobody priced the model; absent on older servers. */
  pricing?: GatewayPricing | null
  /** The operator's price, when one is set. */
  custom_pricing?: GatewayPriceRates | null
  max_input_tokens?: number | null
  max_output_tokens?: number | null
}

export type GatewayFailureClass =
  | 'rate_limit'
  | 'credential'
  | 'quota'
  | 'model_gone'
  | 'transient'
  | 'timeout'
  | 'unreachable'

/** What the last background health check of a model found. */
export interface GatewayModelHealth {
  /** Rate limited is a state of its own: it passes without anyone fixing anything. */
  status: 'healthy' | 'rate_limited' | 'unhealthy' | (string & {})
  /** Why it is not healthy; absent on older servers. */
  failure_class?: GatewayFailureClass | (string & {}) | null
  /** A probe, or real calls that succeeded since the last check. */
  source?: 'probe' | 'traffic' | (string & {})
  /** The upstream's answer; `null` when it could not be reached in time. */
  status_code: number | null
  error_message: string | null
  response_time_ms: number
  checked_at: string | null
}

/** A name several callable models serve; each is a deployment of it. */
export interface GatewayPool {
  name: string
  deployments: number
}

/** One upstream call of a request that made more than one. */
export interface GatewayAttempt {
  model_id: string
  model_name: string
  provider: string
  /** The connection the deployment is registered under. */
  instance_name?: string
  status_code: number
  error_code: string | null
  duration_ms: number
}

/** A provider connection (model instance), with or without models. */
export interface GatewayConnection {
  instance_id: string
  instance_name: string
  provider: string
}

/**
 * A name that is no model here, answered by one that is: `*` stands for any
 * run of characters, letters match in either case, the first rule wins.
 */
export interface GatewayModelRoute {
  pattern: string
  /** A call name of the catalog. */
  model: string
}

/** The search services the gateway can run a model's web searches at. */
export type GatewaySearchProvider =
  | 'tavily'
  | 'brave'
  | 'exa_ai'
  | 'serper'
  | 'perplexity'
  | 'firecrawl'
  | 'linkup'
  | 'searxng'

/** The owner's search service as the server shows it: without its key. */
export interface GatewayWebSearch {
  provider: GatewaySearchProvider
  api_base: string | null
  max_results: number
  has_api_key: boolean
}

/** Left out, the key stored for the same service stays. */
export interface GatewayWebSearchInput {
  provider: GatewaySearchProvider
  api_key?: string
  api_base?: string
  max_results: number
}

export interface GatewayWebSearchHit {
  title: string
  url: string
  snippet: string
  date: string | null
}

/** One search run at a service, saved or not, to see what it gives. */
export interface GatewayWebSearchTrial {
  ok: boolean
  /** `unavailable` or `too_many_requests` when the search failed. */
  error_code: string | null
  /** What went wrong, in the service's own words; never the key. */
  detail: string
  results: GatewayWebSearchHit[]
  duration_ms: number
}

export interface GatewayCatalog {
  new_models_enabled: boolean
  /** In the order they are tried; absent on older servers. */
  model_routes?: GatewayModelRoute[]
  /** `null` while none is set up; absent on older servers. */
  web_search?: GatewayWebSearch | null
  connections: GatewayConnection[]
  models: GatewayCatalogModel[]
}

/** Any setting alone leaves the others as they are. */
export interface GatewaySettingsUpdate {
  new_models_enabled?: boolean
  model_routes?: GatewayModelRoute[]
  /** `null` switches the gateway's web search off. */
  web_search?: GatewayWebSearchInput | null
}

export interface GatewayCatalogModelUpdate extends Partial<GatewayRateLimits> {
  enabled?: boolean
  alias?: string | null
  preferred?: boolean
  description?: string | null
  /** LiteLLM's `weight` and `order`; `null` returns to the default. */
  weight?: number | null
  order?: number | null
  /** Exact decimal strings; `null` returns the model to LiteLLM's price. */
  input_cost_per_token?: string | null
  output_cost_per_token?: string | null
  cache_read_input_token_cost?: string | null
}

export interface GatewayKey extends GatewayRateLimits {
  ipm_limit?: number | null
  id: string
  name: string
  description: string | null
  tags: Record<string, string> | null
  /** Display form only; the secret itself is never returned again. */
  redacted_key: string
  status: GatewayKeyStatus
  expires_at: string | null
  /** Every open model, including ones opened later. */
  allow_all_models: boolean
  /** Whole connections, including models opened there later. */
  allowed_instance_ids: string[]
  /** Registered model ids: a snapshot, later models are not included. */
  allowed_model_ids: string[]
  /** At most one per window, shortest window first; empty without quotas. */
  quotas: GatewayQuotaUse[]
  last_used_at: string | null
  /** When the secret was last replaced; absent on older servers. */
  rotated_at?: string | null
  /** Until when the secret replaced by the last rotation still works. */
  previous_key_expires_at?: string | null
  create_time: number | null
  update_time: number | null
}

/** The creation response is the only place the plaintext key ever appears. */
export interface GatewayKeyCreated extends GatewayKey {
  key: string
}

/** Left out, a key's quotas stay as they are; an empty list removes them. */
export interface GatewayKeyLimitsInput extends Partial<GatewayRateLimits> {
  ipm_limit?: number | null
  quotas?: GatewayQuota[]
}

export interface GatewayKeyScopeInput {
  allow_all_models?: boolean
  allowed_instance_ids?: string[]
  allowed_model_ids?: string[]
}

export interface GatewayKeyCreateInput
  extends GatewayKeyLimitsInput, GatewayKeyScopeInput {
  name: string
  description?: string | null
  expires_at?: string | null
}

export interface GatewayKeyUpdateInput
  extends GatewayKeyLimitsInput, GatewayKeyScopeInput {
  name?: string
  description?: string | null
  expires_at?: string | null
  status?: 'active' | 'disabled'
}

export interface GatewayLog {
  id: string
  key_id: string
  key_name: string
  /** The name the caller sent. */
  model: string | null
  gateway_model_id: string | null
  /** The registered model that served the call. */
  upstream_model_id: string | null
  upstream_model_name: string | null
  endpoint: string
  stream: boolean
  status_code: number
  error_type: string | null
  error_code: string | null
  /** Token counts are `null` when the upstream did not report usage. */
  prompt_tokens: number | null
  completion_tokens: number | null
  total_tokens: number | null
  /** Prompt tokens served from the upstream's cache. */
  cache_read_input_tokens?: number | null
  /** US dollars; `null` when the model has no price or the usage is unknown. */
  cost?: number | null
  /** Every upstream call, in order, when the request made more than one. */
  attempts?: GatewayAttempt[] | null
  usage_source: 'reported' | 'estimated' | 'unavailable' | (string & {})
  started_at: string | null
  first_token_ms: number | null
  duration_ms: number
  end_user: string | null
  client_ip: string | null
  /** The program that called, as its User-Agent names it, e.g. `Claude Code`; absent on older servers. */
  client?: string | null
  client_version?: string | null
  /** The client's own session, when it sends one. */
  session_id?: string | null
  /** What the usage holds beyond token counts, such as `web_search_requests`. */
  usage_details?: Record<string, unknown> | null
}

export interface GatewayLogPage {
  items: GatewayLog[]
  total: number
  page: number
  page_size: number
}

export interface GatewayLogQuery {
  page: number
  page_size: number
  key_id?: string
  model?: string
  end_user?: string
  outcome?: GatewayLogOutcome
  /** An exact HTTP status, e.g. 429. */
  status_code?: number
  /** A client as logged, e.g. `Claude Code`. */
  client?: string
  session_id?: string
  start?: string
  end?: string
}

/** One run of a client that names its session, summed over its calls in the window. */
export interface GatewaySession {
  session_id: string
  key_id: string
  key_name: string
  client: string | null
  client_version: string | null
  /** The first and the latest call of the session in the window. */
  started_at: string | null
  last_at: string | null
  requests: number
  errors: number
  /** Sums over the calls whose usage is known. */
  prompt_tokens: number
  completion_tokens: number
  total_tokens: number
  /** Prompt tokens the upstream served from its cache. */
  cache_read_input_tokens: number
  /** US dollars; `null` when none of its calls was priced. */
  cost: number | null
  /** Time spent in calls, added up. */
  duration_ms: number
  /** The models that answered, by upstream name. */
  models: string[]
}

export interface GatewaySessionPage {
  items: GatewaySession[]
  total: number
  page: number
  page_size: number
}

export interface GatewaySessionQuery {
  page: number
  page_size: number
  key_id?: string
  client?: string
  start?: string
  end?: string
}

export interface GatewayUsageRow {
  key_id?: string
  key_name?: string
  model?: string | null
  day?: string | null
  end_user?: string | null
  requests: number
  errors: number
  prompt_tokens: number
  completion_tokens: number
  total_tokens: number
  /** Calls whose usage is unknown and therefore missing from the token sums. */
  usage_unknown: number
}

export interface GatewayUsage {
  group_by: GatewayUsageGroup
  start: string
  end: string
  items: GatewayUsageRow[]
}

export interface GatewayUsageQuery {
  group_by: GatewayUsageGroup
  key_id?: string
  model?: string
  start?: string
  end?: string
}

export interface GatewayOverviewTotals {
  requests: number
  errors: number
  prompt_tokens: number
  completion_tokens: number
  total_tokens: number
  usage_unknown: number
  /** US dollars; calls of unpriced models add nothing. Absent on older servers. */
  spend?: number
  /** Median first-token latency of streamed calls; `null` when none. */
  first_token_p50_ms: number | null
  /** Median and p95 duration of answered calls; `null` when none, absent on older servers. */
  duration_p50_ms?: number | null
  duration_p95_ms?: number | null
}

export interface GatewayOverviewBucket {
  start: string
  requests: number
  errors: number
  /** Tokens of the calls with known usage; absent on older servers. */
  total_tokens?: number
  prompt_tokens?: number
  completion_tokens?: number
  spend?: number
  /** The bucket by model, keyed like `series_models`; absent on older servers. */
  models?: Record<
    string,
    { requests: number; total_tokens: number; spend: number }
  >
  /** How long answered calls of the bucket took; `null` when it has none. */
  latency?: {
    p50_ms: number | null
    p95_ms: number | null
    first_token_p50_ms: number | null
  } | null
}

export interface GatewayOverview {
  /** `null` when the data plane listens on a wildcard host. */
  base_url: string | null
  listen_port: number
  data_plane: 'up' | 'down'
  counts: { providers: number; callable_models: number; active_keys: number }
  window: { start: string; end: string; days: number }
  totals: GatewayOverviewTotals
  previous_requests: number
  errors_by_code: Array<{
    status_code: number
    code: string | null
    count: number
  }>
  bucket: 'hour' | 'day'
  series: GatewayOverviewBucket[]
  /** The models each bucket is split by, busiest first; a `null` name is every other model together. */
  series_models?: Array<{
    model_id: string
    name: string | null
    provider: string | null
  }>
  top_models: Array<{
    model_id: string
    name: string
    provider: string
    requests: number
    total_tokens: number
    spend?: number
  }>
  top_keys: Array<{
    key_id: string
    key_name: string
    requests: number
    total_tokens: number
    spend?: number
  }>
  recent_errors: GatewayLog[]
}

export interface GatewayImportRow {
  source_id: string
  name: string
  action?: 'would_import' | 'imported' | 'already_imported'
  error?: string
  unresolved?: string[]
  current_status?: GatewayKeyStatus
  requested_policy: {
    status: GatewayKeyStatus
    expires_at: string | null
    allow_all_models: boolean
    allowed_instance_ids: string[]
    allowed_model_ids: string[]
  }
}

export interface GatewayImportReport {
  applied: boolean
  results: GatewayImportRow[]
}

export interface GatewayImportBatch {
  source: string
  keys: Array<
    GatewayKeyCreateInput & {
      tenant_id: string
      source_id: string
      sha256: string
      alternate_sha256?: string[]
      allow_raw_authorization?: boolean
      tags?: Record<string, string> | null
      status: GatewayKeyStatus
      unresolved: string[]
    }
  >
}
