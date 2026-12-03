import { apiClient } from '@/api/client'
import { API_BASE_URL } from '@/constants'
import type {
  GatewayCatalog,
  GatewayCatalogModel,
  GatewayCatalogModelUpdate,
  GatewayImportBatch,
  GatewayImportReport,
  GatewayKey,
  GatewayKeyCreateInput,
  GatewayKeyCreated,
  GatewayKeyUpdateInput,
  GatewayLogPage,
  GatewayLogQuery,
  GatewayOverview,
  GatewaySessionPage,
  GatewaySessionQuery,
  GatewaySettingsUpdate,
  GatewayUsage,
  GatewayUsageQuery,
  GatewayWebSearchInput,
  GatewayWebSearchTrial,
  GatewayWindow,
} from '@/api/model-gateway-types'

/**
 * Management API of the model gateway. The backend contract is documented in
 * `MultiRAG:docs/model-gateway/README.md`.
 *
 * The routes exist only while the gateway is enabled on the server. A 404
 * therefore means "not enabled", which callers detect with
 * `isMissingRouteError` instead of treating it as a failure.
 */
const rest = { baseURL: `${API_BASE_URL}/api` }
const base = '/v1/model-gateway'

const path = (segment: string, id?: string | number) =>
  id === undefined
    ? `${base}/${segment}`
    : `${base}/${segment}/${encodeURIComponent(String(id))}`

export * from '@/api/model-gateway-types'

export const modelGatewayAPI = {
  importKeys(
    mode: 'preview' | 'apply',
    batch: GatewayImportBatch,
  ): Promise<GatewayImportReport> {
    return apiClient.post(path(`keys/import/${mode}`), batch, rest)
  },

  getCatalog(signal?: AbortSignal): Promise<GatewayCatalog> {
    return apiClient.get(path('catalog'), { ...rest, signal })
  },

  updateCatalogModel(
    modelId: string,
    input: GatewayCatalogModelUpdate,
  ): Promise<GatewayCatalogModel> {
    return apiClient.patch(path('catalog/models', modelId), input, rest)
  },

  /** Opens or closes every model of one connection; returns the catalog. */
  updateCatalogInstance(
    instanceId: string,
    input: { enabled: boolean },
  ): Promise<GatewayCatalog> {
    return apiClient.patch(path('catalog/instances', instanceId), input, rest)
  },

  /** The default for models registered later, the model routes, the search service; returns the catalog. */
  updateSettings(input: GatewaySettingsUpdate): Promise<GatewayCatalog> {
    return apiClient.patch(path('settings'), input, rest)
  },

  /** Runs one search at a service, saved or not; nothing is stored. */
  tryWebSearch(
    input: GatewayWebSearchInput & { query?: string },
  ): Promise<GatewayWebSearchTrial> {
    return apiClient.post(path('settings/web-search/test'), input, rest)
  },

  getOverview(
    days: GatewayWindow,
    signal?: AbortSignal,
  ): Promise<GatewayOverview> {
    return apiClient.get(path('overview'), {
      ...rest,
      params: { days },
      signal,
    })
  },

  listKeys(signal?: AbortSignal): Promise<GatewayKey[]> {
    return apiClient.get(path('keys'), { ...rest, signal })
  },

  createKey(input: GatewayKeyCreateInput): Promise<GatewayKeyCreated> {
    return apiClient.post(path('keys'), input, rest)
  },

  updateKey(id: string, input: GatewayKeyUpdateInput): Promise<GatewayKey> {
    return apiClient.patch(path('keys', id), input, rest)
  },

  /** A new secret for the same key; the old one works for the grace period. */
  rotateKey(
    id: string,
    gracePeriodSeconds: number,
  ): Promise<GatewayKeyCreated> {
    return apiClient.post(
      `${path('keys', id)}/rotate`,
      { grace_period_seconds: gracePeriodSeconds },
      rest,
    )
  },

  revokeKey(id: string): Promise<GatewayKey> {
    return apiClient.post(`${path('keys', id)}/revoke`, undefined, rest)
  },

  queryLogs(
    query: GatewayLogQuery,
    signal?: AbortSignal,
  ): Promise<GatewayLogPage> {
    return apiClient.get(path('logs'), { ...rest, params: query, signal })
  },

  /** Sessions of clients that name theirs, the latest active first; absent on older servers. */
  querySessions(
    query: GatewaySessionQuery,
    signal?: AbortSignal,
  ): Promise<GatewaySessionPage> {
    return apiClient.get(path('sessions'), { ...rest, params: query, signal })
  },

  usage(query: GatewayUsageQuery, signal?: AbortSignal): Promise<GatewayUsage> {
    return apiClient.get(path('usage'), { ...rest, params: query, signal })
  },
}
