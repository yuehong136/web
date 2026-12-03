import assert from 'node:assert/strict'
import test from 'node:test'
import { apiClient, type RequestConfig } from '../client'
import { modelGatewayAPI } from '../model-gateway'

const modelId = (value: number) => value.toString(16).padStart(32, '0')

type Verb = 'get' | 'post' | 'patch' | 'delete'
type Call = {
  verb: Verb
  endpoint: string
  data?: unknown
  config?: RequestConfig
}

/** Replace the client verbs with recorders; `restore` puts the originals back. */
function recordCalls(result: unknown = {}) {
  const calls: Call[] = []
  const originals = {
    get: apiClient.get,
    post: apiClient.post,
    patch: apiClient.patch,
    delete: apiClient.delete,
  }
  apiClient.get = (async (endpoint: string, config?: RequestConfig) => {
    calls.push({ verb: 'get', endpoint, config })
    return result
  }) as typeof apiClient.get
  apiClient.delete = (async (endpoint: string, config?: RequestConfig) => {
    calls.push({ verb: 'delete', endpoint, config })
    return result
  }) as typeof apiClient.delete
  for (const verb of ['post', 'patch'] as const) {
    apiClient[verb] = (async (
      endpoint: string,
      data?: unknown,
      config?: RequestConfig,
    ) => {
      calls.push({ verb, endpoint, data, config })
      return result
    }) as typeof apiClient.post
  }
  return {
    calls,
    restore: () => Object.assign(apiClient, originals),
  }
}

test('every route targets the RESTful model-gateway prefix', async () => {
  const { calls, restore } = recordCalls()
  try {
    await modelGatewayAPI.getCatalog()
    await modelGatewayAPI.updateCatalogModel(modelId(11), { enabled: false })
    await modelGatewayAPI.updateCatalogInstance('8c1f/a', { enabled: true })
    await modelGatewayAPI.updateSettings({ new_models_enabled: false })
    await modelGatewayAPI.getOverview(30)
    await modelGatewayAPI.listKeys()
    await modelGatewayAPI.updateKey('k 1', { rpm_limit: null })
    await modelGatewayAPI.revokeKey('k 1')
  } finally {
    restore()
  }

  assert.deepEqual(
    calls.map((call) => `${call.verb} ${call.endpoint}`),
    [
      'get /v1/model-gateway/catalog',
      `patch /v1/model-gateway/catalog/models/${modelId(11)}`,
      'patch /v1/model-gateway/catalog/instances/8c1f%2Fa',
      'patch /v1/model-gateway/settings',
      'get /v1/model-gateway/overview',
      'get /v1/model-gateway/keys',
      'patch /v1/model-gateway/keys/k%201',
      'post /v1/model-gateway/keys/k%201/revoke',
    ],
  )
  assert.ok(calls.every((call) => call.config?.baseURL?.endsWith('/api')))
  assert.deepEqual(calls[1]?.data, { enabled: false })
  assert.deepEqual(calls[2]?.data, { enabled: true })
  assert.deepEqual(calls[3]?.data, { new_models_enabled: false })
  assert.deepEqual(calls[4]?.config?.params, { days: 30 })
  // Revoking carries no body, and an explicit null survives to clear a limit.
  assert.equal(calls[7]?.data, undefined)
  assert.deepEqual(calls[6]?.data, { rpm_limit: null })
})

test('createKey sends the scope as connection and model ids and returns the one-time plaintext', async () => {
  const created = { id: 'k1', name: 'runner', key: 'sk-mrag-plaintext' }
  const { calls, restore } = recordCalls(created)
  const input = {
    name: 'runner',
    allow_all_models: false,
    allowed_instance_ids: ['8c1f'],
    allowed_model_ids: [modelId(21)],
    rpm_limit: 60,
    quotas: [
      { window: 'month' as const, unit: 'tokens' as const, limit: 1000 },
    ],
  }
  let result: unknown
  try {
    result = await modelGatewayAPI.createKey(input)
  } finally {
    restore()
  }

  assert.equal(calls[0]?.verb, 'post')
  assert.equal(calls[0]?.endpoint, '/v1/model-gateway/keys')
  assert.deepEqual(calls[0]?.data, input)
  assert.deepEqual(result, created)
})

test('log and usage queries pass their filters as params with the abort signal', async () => {
  const { calls, restore } = recordCalls({ items: [] })
  const controller = new AbortController()
  try {
    await modelGatewayAPI.queryLogs(
      { page: 2, page_size: 50, key_id: 'k1', outcome: 'error' },
      controller.signal,
    )
    await modelGatewayAPI.usage(
      { group_by: 'day', key_id: 'k1', start: '2026-11-01T00:00:00.000Z' },
      controller.signal,
    )
    await modelGatewayAPI.getOverview(1, controller.signal)
  } finally {
    restore()
  }

  assert.equal(calls[0]?.endpoint, '/v1/model-gateway/logs')
  assert.deepEqual(calls[0]?.config?.params, {
    page: 2,
    page_size: 50,
    key_id: 'k1',
    outcome: 'error',
  })
  assert.equal(calls[0]?.config?.signal, controller.signal)
  assert.equal(calls[1]?.endpoint, '/v1/model-gateway/usage')
  assert.deepEqual(calls[1]?.config?.params, {
    group_by: 'day',
    key_id: 'k1',
    start: '2026-11-01T00:00:00.000Z',
  })
  assert.deepEqual(calls[2]?.config?.params, { days: 1 })
  assert.equal(calls[2]?.config?.signal, controller.signal)
})

test('model routes are saved through the settings, and logs are asked for by client and session', async () => {
  const { calls, restore } = recordCalls({ items: [] })
  const routes = [
    { pattern: 'claude-opus*', model: 'qwen-max' },
    { pattern: 'claude-*', model: 'qwen-flash' },
  ]
  try {
    await modelGatewayAPI.updateSettings({ model_routes: routes })
    await modelGatewayAPI.updateSettings({ model_routes: [] })
    await modelGatewayAPI.queryLogs({
      page: 1,
      page_size: 1,
      client: 'Claude Code',
      session_id: 'c0ffee',
    })
  } finally {
    restore()
  }

  assert.equal(calls[0]?.endpoint, '/v1/model-gateway/settings')
  // The rules go as they are, in order; the default for new models is not touched.
  assert.deepEqual(calls[0]?.data, { model_routes: routes })
  // An empty list is sent, not dropped: it is how the rules are cleared.
  assert.deepEqual(calls[1]?.data, { model_routes: [] })
  assert.deepEqual(calls[2]?.config?.params, {
    page: 1,
    page_size: 1,
    client: 'Claude Code',
    session_id: 'c0ffee',
  })
})

test('sessions are asked for on their own route with the filters a session has', async () => {
  const { calls, restore } = recordCalls({ items: [] })
  const controller = new AbortController()
  const query = {
    page: 2,
    page_size: 20,
    key_id: 'k1',
    client: 'Codex',
    start: '2026-12-01T00:00:00.000Z',
  }
  try {
    await modelGatewayAPI.querySessions(query, controller.signal)
  } finally {
    restore()
  }

  assert.equal(calls[0]?.verb, 'get')
  assert.equal(calls[0]?.endpoint, '/v1/model-gateway/sessions')
  assert.deepEqual(calls[0]?.config?.params, query)
  assert.equal(calls[0]?.config?.signal, controller.signal)
})
