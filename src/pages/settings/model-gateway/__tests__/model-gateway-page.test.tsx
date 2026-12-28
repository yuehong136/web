// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClientProvider } from '@tanstack/react-query'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { APIError } from '@/api/client-types'
import type {
  GatewayCatalog,
  GatewayCatalogModel,
  GatewayKey,
  GatewayLog,
  GatewayOverview,
} from '@/api/model-gateway'
import { createQueryClient } from '@/lib/query-client'
import { setProductLanguage } from '@/locales/i18n'
import { ModelGatewayPage } from '@/pages/settings/model-gateway'
import { useAuthStore } from '@/stores/auth'
import { createHash, webcrypto } from 'node:crypto'

const modelId = (value: number) => value.toString(16).padStart(32, '0')

const mocks = vi.hoisted(() => ({
  getCatalog: vi.fn(),
  updateCatalogModel: vi.fn(),
  updateCatalogInstance: vi.fn(),
  updateSettings: vi.fn(),
  getOverview: vi.fn(),
  listKeys: vi.fn(),
  createKey: vi.fn(),
  importKeys: vi.fn(),
  updateKey: vi.fn(),
  revokeKey: vi.fn(),
  rotateKey: vi.fn(),
  queryLogs: vi.fn(),
  usage: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
  notify: vi.fn(),
}))
vi.mock('@/api/model-gateway', async (original) => ({
  ...(await original<typeof import('@/api/model-gateway')>()),
  modelGatewayAPI: {
    getCatalog: mocks.getCatalog,
    updateCatalogModel: mocks.updateCatalogModel,
    updateCatalogInstance: mocks.updateCatalogInstance,
    updateSettings: mocks.updateSettings,
    getOverview: mocks.getOverview,
    listKeys: mocks.listKeys,
    createKey: mocks.createKey,
    importKeys: mocks.importKeys,
    updateKey: mocks.updateKey,
    revokeKey: mocks.revokeKey,
    rotateKey: mocks.rotateKey,
    queryLogs: mocks.queryLogs,
    usage: mocks.usage,
  },
}))
vi.mock('@/lib/toast', () => ({
  toast: { success: mocks.success, error: mocks.error },
}))

const PLAINTEXT = `sk-mrag-${'a'.repeat(32)}-${'S'.repeat(43)}`

const model = (
  overrides: Partial<GatewayCatalogModel> &
    Pick<GatewayCatalogModel, 'model_id' | 'model_name'>,
): GatewayCatalogModel => ({
  provider: 'Tongyi-Qianwen',
  instance_id: 'tq',
  instance_name: 'default',
  model_types: ['chat'],
  servable_types: ['chat'],
  supports_vision: false,
  state: 'callable',
  reason: null,
  enabled: true,
  enabled_by_default: true,
  call_name: overrides.model_name,
  names: [
    overrides.model_name,
    `${overrides.provider ?? 'Tongyi-Qianwen'}/${overrides.model_name}`,
  ],
  alias: null,
  preferred: false,
  shares_name: false,
  description: null,
  rpm_limit: null,
  tpm_limit: null,
  max_parallel_requests: null,
  requests_7d: 0,
  ...overrides,
})

const catalog: GatewayCatalog = {
  new_models_enabled: true,
  connections: [
    { instance_id: 'tq', instance_name: 'default', provider: 'Tongyi-Qianwen' },
    { instance_id: 'vl', instance_name: 'gpu-a', provider: 'VLLM' },
    { instance_id: 'zp', instance_name: 'default', provider: 'ZHIPU-AI' },
  ],
  models: [
    model({
      model_id: modelId(11),
      model_name: 'qwen-flash',
      requests_7d: 9812,
    }),
    model({
      model_id: modelId(12),
      model_name: 'qwen-max',
      state: 'closed',
      enabled: false,
    }),
    model({
      model_id: modelId(13),
      model_name: 'qwen-plus',
      shares_name: true,
      weight: 3,
      order: 1,
      pools: [{ name: 'qwen-plus', deployments: 2 }],
      rpm_limit: 600,
    }),
    model({
      model_id: modelId(21),
      model_name: 'Qwen3-32B',
      provider: 'VLLM',
      instance_id: 'vl',
      instance_name: 'gpu-a',
    }),
    model({
      model_id: modelId(31),
      model_name: 'glm-4-plus',
      provider: 'ZHIPU-AI',
      instance_id: 'zp',
      state: 'unavailable',
      reason: 'provider_not_supported',
    }),
  ],
}

const gatewayKey = (overrides: Partial<GatewayKey> = {}): GatewayKey => ({
  id: 'k1',
  name: 'support-bot',
  description: null,
  tags: null,
  redacted_key: 'sk-mrag-k7q2m9x4…',
  status: 'active',
  expires_at: null,
  allow_all_models: false,
  allowed_instance_ids: ['tq'],
  allowed_model_ids: [modelId(21), modelId(99)],
  rpm_limit: 120,
  tpm_limit: null,
  max_parallel_requests: null,
  quotas: [
    {
      window: 'month',
      unit: 'tokens',
      limit: 30_000_000,
      used: 18_600_000,
      remaining: 11_400_000,
      resets_at: '2099-01-01T00:00:00Z',
    },
  ],
  last_used_at: null,
  create_time: 1,
  update_time: 1,
  ...overrides,
})

const log: GatewayLog = {
  id: 'req_1',
  key_id: 'k1',
  key_name: 'support-bot',
  model: 'qwen-plus',
  gateway_model_id: null,
  upstream_model_id: modelId(13),
  upstream_model_name: null,
  endpoint: 'chat.completions',
  stream: false,
  status_code: 429,
  error_type: 'requests',
  error_code: 'rate_limit_exceeded',
  prompt_tokens: null,
  completion_tokens: null,
  total_tokens: null,
  usage_source: 'unavailable',
  started_at: '2026-11-17T08:41:55Z',
  first_token_ms: null,
  duration_ms: 3,
  end_user: null,
  client_ip: '10.0.0.1',
}

const overview: GatewayOverview = {
  base_url: 'http://127.0.0.1:9390/v1',
  listen_port: 9390,
  data_plane: 'up',
  counts: { providers: 3, callable_models: 2, active_keys: 1 },
  window: {
    start: '2026-11-10T12:00:00+00:00',
    end: '2026-11-17T12:00:00+00:00',
    days: 7,
  },
  totals: {
    requests: 100,
    errors: 4,
    prompt_tokens: 1000,
    completion_tokens: 500,
    total_tokens: 1500,
    usage_unknown: 0,
    first_token_p50_ms: 620,
  },
  previous_requests: 80,
  errors_by_code: [{ status_code: 429, code: 'rate_limit_exceeded', count: 3 }],
  bucket: 'day',
  series: [{ start: '2026-11-17T00:00:00+00:00', requests: 100, errors: 4 }],
  top_models: [],
  top_keys: [],
  recent_errors: [log],
}

let root: Root
let container: HTMLDivElement

const flush = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
const waitFor = async <T,>(find: () => T | null | undefined | false) => {
  for (let attempt = 0; attempt < 60; attempt++) {
    const found = find()
    if (found) return found
    await flush()
  }
  throw new Error('Timed out waiting for element')
}
const pageText = () => document.body.textContent ?? ''
const button = (text: string) =>
  Array.from(document.querySelectorAll<HTMLButtonElement>('button')).find(
    (element) => element.textContent?.trim() === text,
  )
const labelled = <T extends HTMLElement = HTMLElement>(label: string) =>
  document.querySelector<T>(`[aria-label="${label}"]`)
const submit = () =>
  document.querySelector<HTMLButtonElement>('form button[type="submit"]')!
const click = async (element: HTMLElement) => {
  await act(async () => element.click())
  await flush()
}
const typeInto = (field: HTMLInputElement, value: string) =>
  act(async () => {
    const { set } = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!
    set!.call(field, value)
    field.dispatchEvent(new Event('input', { bubbles: true }))
  })

async function renderPage(entry = '/settings/model-gateway') {
  const client = createQueryClient({ notifyMutationError: mocks.notify })
  const router = createMemoryRouter(
    [{ path: '/settings/model-gateway', element: <ModelGatewayPage /> }],
    { initialEntries: [entry] },
  )
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    ),
  )
  return router
}

beforeEach(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  vi.clearAllMocks()
  mocks.getCatalog.mockResolvedValue(catalog)
  mocks.listKeys.mockResolvedValue([gatewayKey()])
  mocks.getOverview.mockResolvedValue(overview)
  mocks.queryLogs.mockResolvedValue({
    items: [log],
    total: 1,
    page: 1,
    page_size: 20,
  })
  mocks.usage.mockResolvedValue({
    group_by: 'day',
    start: '',
    end: '',
    items: [],
  })
  await setProductLanguage('en-US')
  // jsdom has no ResizeObserver for measured controls.
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  useAuthStore.setState({ user: null })
  container.remove()
  vi.unstubAllGlobals()
})

it('only offers import to an administrator, previews digests and applies the reviewed file', async () => {
  await renderPage('/settings/model-gateway?tab=keys')
  await waitFor(() => pageText().includes('support-bot'))
  expect(button('Import existing keys')).toBeUndefined()
  await act(async () =>
    useAuthStore.setState({
      user: {
        id: 'admin',
        email: '',
        username: 'admin',
        tenant_id: 'admin',
        is_active: true,
        created_at: '',
        updated_at: '',
        is_superuser: true,
      },
    }),
  )
  await click(await waitFor(() => button('Import existing keys')))
  vi.stubGlobal('crypto', webcrypto)
  const fileInput =
    document.querySelector<HTMLInputElement>('input[type=file]')!
  const key = 'sk-' + 'a'.repeat(40)
  const fields = {
    name: 'team',
    status: 'disabled',
    expires_at: null,
    source_id: '7',
    unresolved: [],
  }
  const selectFile = async (entry: Record<string, unknown>) => {
    const value = JSON.stringify({ source: 'previous', keys: [entry] })
    const file = Object.assign(new File([value], 'manifest.json'), {
      text: async () => value,
    })
    Object.defineProperty(fileInput, 'files', {
      configurable: true,
      value: [file],
    })
    await act(async () => {
      fileInput.dispatchEvent(new Event('change', { bubbles: true }))
    })
  }
  const row = {
    source_id: '7',
    name: 'team',
    requested_policy: {
      status: 'disabled',
      expires_at: null,
      allowed_model_ids: [],
      allowed_instance_ids: [],
    },
  }
  await selectFile({ ...fields, key })
  mocks.importKeys.mockResolvedValueOnce({
    applied: false,
    results: [{ ...row, error: 'name_in_use' }],
  })
  await click(button('Preview import')!)
  await waitFor(() => pageText().includes('Name already in use'))
  expect(button('Confirm import')).toBeUndefined()
  const expected = {
    source: 'previous',
    keys: [
      {
        ...fields,
        tenant_id: 'admin',
        sha256: createHash('sha256').update(key).digest('hex'),
      },
    ],
  }
  expect(mocks.importKeys).toHaveBeenLastCalledWith('preview', expected)
  await selectFile({ ...fields, key })
  mocks.importKeys.mockResolvedValueOnce({
    applied: false,
    results: [{ ...row, action: 'would_import' }],
  })
  await click(button('Preview import')!)
  await waitFor(() => button('Confirm import'))
  await selectFile({ ...fields, key, tenant_id: 'other' })
  expect(button('Confirm import')).toBeUndefined()
  await click(button('Preview import')!)
  await waitFor(() => pageText().includes('target tenant differs'))
  expect(mocks.importKeys).toHaveBeenCalledTimes(2)
  await selectFile({ ...fields, key })
  mocks.importKeys.mockResolvedValueOnce({
    applied: false,
    results: [{ ...row, action: 'would_import' }],
  })
  await click(button('Preview import')!)
  mocks.importKeys.mockResolvedValueOnce({
    applied: true,
    results: [{ ...row, action: 'imported' }],
  })
  await click(await waitFor(() => button('Confirm import')))
  await waitFor(() => pageText().includes('Finished processing'))
  expect(mocks.importKeys).toHaveBeenLastCalledWith('apply', expected)
  expect(mocks.listKeys.mock.calls.length).toBeGreaterThan(1)
  expect(pageText()).not.toContain(key)
})

it('says the gateway is not enabled when its routes do not exist', async () => {
  mocks.getCatalog.mockRejectedValue(
    new APIError(404, 'HTTP_ERROR', 'Not Found'),
  )
  mocks.listKeys.mockRejectedValue(new APIError(404, 'HTTP_ERROR', 'Not Found'))

  await renderPage()
  await waitFor(() => pageText().includes('The model gateway is not enabled'))

  expect(pageText()).toContain('model_gateway.enabled')
  // A missing route is final: it must not be retried.
  expect(mocks.getCatalog).toHaveBeenCalledTimes(1)
  expect(document.querySelector('[role="tab"]')).toBeNull()
})

it('shows the base URL with a sample for the first callable chat model', async () => {
  await renderPage()
  const baseUrl = await waitFor(() =>
    document.querySelector('[data-testid="gateway-base-url"]'),
  )

  expect(baseUrl.textContent).toBe('http://127.0.0.1:9390/v1')
  expect(
    document.querySelector('[data-testid="code-sample-python"]')?.textContent,
  ).toContain('model="qwen-flash"')
  expect(pageText()).toContain('Data plane running')
  expect(pageText()).toContain('+25% vs previous period')
  expect(pageText()).toContain('rate_limit_exceeded')
  expect(mocks.getOverview).toHaveBeenCalledWith(7, expect.anything())
})

it.each(['OpenAI', 'VolcEngine', 'BFL', 'Gemini', 'Tongyi-Qianwen'])(
  'offers only matching %s image samples in an image-only catalog',
  async (provider) => {
    const ark = provider === 'VolcEngine'
    mocks.getCatalog.mockResolvedValue({
      ...catalog,
      models: [
        model({
          provider,
          model_id: modelId(41),
          model_name: 'upstream',
          call_name: 'art',
          names: ['art'],
          model_types: ['image_generation'],
          servable_types: ['image_generation'],
          endpoints: ark
            ? ['images.generations']
            : ['images.generations', 'images.edits'],
        }),
      ],
    })
    await renderPage()
    const code = () =>
      document.querySelector('pre[data-testid^="code-sample-"]')?.textContent
    await waitFor(() => code()?.includes('client.images.generate('))
    expect(code()).toContain('model="art"')
    expect(code()).not.toContain('input.png')
    expect(code()).not.toContain('quality=')
    expect(code()?.includes('response_format=')).toBe(ark)
    await click(button('Image editing')!)
    expect(code()).toContain(ark ? 'extra_body=' : 'client.images.edit(')
    expect(code()).toContain('input.png')
    await click(button('curl')!)
    expect(code()).toContain(
      ark ? '/v1/images/generations' : '/v1/images/edits',
    )
    expect(code()).toContain(ark ? '--data-binary @-' : 'image=@input.png')
    await click(button('Node.js')!)
    expect(code()).toContain(ark ? 'data:image/png;base64,' : 'new FormData()')
    expect(code()).toContain("writeFile('output.' + ext")
    expect(code()).toContain("'/9j/': 'jpg'")
    await act(async () => setProductLanguage('zh-CN'))
    expect(code()).toContain('把天空换成晚霞')
    await click(button('对话')!)
    expect(pageText()).toContain('暂无适用模型')
    expect(code()).toBeUndefined()
  },
)

it('groups the catalog by connection and opens a model with its id', async () => {
  mocks.updateCatalogModel.mockResolvedValue({
    ...catalog.models[1],
    enabled: true,
    state: 'callable',
  })
  mocks.updateCatalogInstance.mockResolvedValue(catalog)
  await renderPage('/settings/model-gateway?tab=models')
  const section = await waitFor(() => labelled('Tongyi-Qianwen · default'))

  expect(section.textContent).toContain('Tongyi-Qianwen/')
  expect(section.textContent).toContain('2 / 3 models open')
  // A model that serves a name with others says so, with its place in the order.
  expect(section.textContent).toContain('2 deployments')
  expect(section.textContent).toContain('Order 1 · Weight 3')
  expect(section.textContent).toContain('600 req/min')
  expect(labelled('VLLM · gpu-a')).not.toBeNull()
  // A provider the gateway cannot relay collapses into one card.
  expect(labelled('ZHIPU-AI')?.textContent).toContain('glm-4-plus')
  expect(pageText()).toContain('3 / 4 models open on the gateway')

  await click(labelled('Open qwen-max on the gateway')!)
  expect(mocks.updateCatalogModel).toHaveBeenCalledWith(modelId(12), {
    enabled: true,
  })

  const openAll = labelled('Open all models of Tongyi-Qianwen · default')!
  expect(openAll.getAttribute('aria-checked')).toBe('false')
  await click(openAll)
  expect(mocks.updateCatalogInstance).toHaveBeenCalledWith('tq', {
    enabled: true,
  })
})

it('lists keys with their scope, stale grants and quota', async () => {
  await renderPage('/settings/model-gateway?tab=keys')
  await waitFor(() => pageText().includes('support-bot'))

  expect(pageText()).toContain('Tongyi-Qianwen all · VLLM 1')
  // Model 99 is no longer in the catalog.
  expect(pageText()).toContain('1 no longer valid')
  expect(pageText()).toContain('This month 18.6M / 30M')
  expect(pageText()).toContain('Never expires')
})

it('turns a checked connection into picked models when one is unchecked', async () => {
  mocks.listKeys.mockResolvedValue([])
  mocks.createKey.mockResolvedValue({
    ...gatewayKey({
      id: 'k2',
      name: 'indexer',
      allowed_instance_ids: ['vl'],
      allowed_model_ids: [modelId(13)],
    }),
    key: PLAINTEXT,
  })
  await renderPage('/settings/model-gateway?tab=keys')
  await click(await waitFor(() => button('Create key')))
  await typeInto(
    await waitFor(() =>
      document.querySelector<HTMLInputElement>('#gateway-key-name'),
    ),
    'indexer',
  )

  const tongyi = labelled('Allow every model of Tongyi-Qianwen · default')!
  await click(tongyi)
  expect(tongyi.getAttribute('aria-checked')).toBe('true')
  expect(pageText()).toContain('This key can call 2 models now')

  await click(labelled('Allow qwen-flash')!)
  expect(tongyi.getAttribute('aria-checked')).toBe('mixed')
  await click(labelled('Allow every model of VLLM · gpu-a')!)
  // A closed model cannot be picked.
  expect(labelled<HTMLButtonElement>('Allow qwen-max')?.disabled).toBe(true)

  await click(submit())
  await waitFor(() => mocks.createKey.mock.calls.length > 0)
  expect(mocks.createKey).toHaveBeenCalledWith({
    name: 'indexer',
    description: null,
    allow_all_models: false,
    allowed_instance_ids: ['vl'],
    allowed_model_ids: [modelId(13)],
    rpm_limit: null,
    tpm_limit: null,
    max_parallel_requests: null,
    quotas: [],
    expires_at: null,
  })
})

it('distinguishes image usage from total spend in the key list and detail', async () => {
  mocks.listKeys.mockResolvedValue([
    gatewayKey({
      ipm_limit: 5,
      quotas: [
        {
          unit: 'image_usd',
          window: 'day',
          limit: 1.25,
          used: 0.75,
          remaining: 0.5,
          resets_at: '2099-01-01T00:00:00Z',
        },
      ],
    }),
  ])
  await renderPage('/settings/model-gateway?tab=keys')
  const row = await waitFor(() =>
    document.querySelector<HTMLButtonElement>('button[aria-pressed="false"]'),
  )
  expect(pageText()).toContain('Images today $0.75 / $1.25')
  await click(row)
  await waitFor(() => pageText().includes('Limits and details'))
  expect(pageText()).toContain('Images per minute')
  expect(pageText()).toContain('$1.25 per day for images')
})

it('submits the requested image rate and UTC daily image spend separately', async () => {
  mocks.listKeys.mockResolvedValue([])
  mocks.createKey.mockResolvedValue({ ...gatewayKey(), key: PLAINTEXT })
  await renderPage('/settings/model-gateway?tab=keys')
  await click(await waitFor(() => button('Create key')))
  await typeInto(
    await waitFor(() =>
      document.querySelector<HTMLInputElement>('#gateway-key-name'),
    ),
    'gallery',
  )
  const limits = await waitFor(() =>
    Array.from(document.querySelectorAll('button')).find((node) =>
      node.textContent?.includes('Usage limits'),
    ),
  )
  await click(limits)
  const ipm = await waitFor(() =>
    document.querySelector<HTMLInputElement>('#gateway-key-ipm'),
  )
  expect(ipm.labels?.[0]?.textContent).toBe('Images per minute')
  await typeInto(ipm, '4')
  await typeInto(
    document.querySelector<HTMLInputElement>('#gateway-key-image-budget')!,
    '1.25',
  )
  await click(submit())
  await waitFor(() => mocks.createKey.mock.calls.length > 0)
  expect(mocks.createKey).toHaveBeenCalledWith(
    expect.objectContaining({
      ipm_limit: 4,
      quotas: [{ window: 'day', unit: 'image_usd', limit: 1.25 }],
    }),
  )
})

it('shows the new key once with environment variables, then forgets it', async () => {
  mocks.createKey.mockResolvedValue({
    ...gatewayKey({ id: 'k2', name: 'indexer', allow_all_models: true }),
    key: PLAINTEXT,
  })
  await renderPage('/settings/model-gateway?tab=keys')
  await click(await waitFor(() => button('Create key')))
  await typeInto(
    await waitFor(() =>
      document.querySelector<HTMLInputElement>('#gateway-key-name'),
    ),
    'indexer',
  )
  await click(submit())
  const env = await waitFor(() =>
    document.querySelector('[data-testid="code-sample-env"]'),
  )

  expect(env.textContent).toBe(
    `OPENAI_BASE_URL=http://127.0.0.1:9390/v1\nOPENAI_API_KEY=${PLAINTEXT}`,
  )
  expect(pageText()).toContain('Can call 3 models, and models opened later')
  expect(pageText()).toContain('The full key is shown only this once')
  expect(button('Download .env')).toBeDefined()

  await click(button('Done')!)
  await waitFor(() => !pageText().includes(PLAINTEXT))
  expect(document.body.innerHTML).not.toContain(PLAINTEXT)
})

it('shows a fixed message when creation fails, never the server text', async () => {
  mocks.createKey.mockRejectedValue(
    new APIError(
      409,
      '409',
      'duplicate key value violates unique constraint "uq_gateway_keys_tenant_name_live"',
    ),
  )
  await renderPage('/settings/model-gateway?tab=keys')
  await click(await waitFor(() => button('Create key')))
  await typeInto(
    await waitFor(() =>
      document.querySelector<HTMLInputElement>('#gateway-key-name'),
    ),
    'support-bot',
  )

  await click(submit())
  const alert = await waitFor(() => document.querySelector('[role="alert"]'))

  expect(alert.textContent).toBe('This name is already in use.')
  expect(pageText()).not.toContain('uq_gateway_keys')
})

it('reads log filters from the link and writes new ones back to it', async () => {
  const router = await renderPage(
    '/settings/model-gateway?tab=logs&key=k1&outcome=error&range=7',
  )
  await waitFor(() => mocks.queryLogs.mock.calls.length > 0)

  expect(mocks.queryLogs.mock.calls[0][0]).toMatchObject({
    page: 1,
    page_size: 20,
    key_id: 'k1',
    outcome: 'error',
  })

  const endUser = labelled<HTMLInputElement>('End user')!
  await typeInto(endUser, 'wx_8812')
  await act(async () => {
    endUser.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }),
    )
  })
  await flush()

  const params = new URLSearchParams(router.state.location.search)
  expect(params.get('user')).toBe('wx_8812')
  expect(params.get('key')).toBe('k1')
  expect(params.get('tab')).toBe('logs')
  await waitFor(() =>
    mocks.queryLogs.mock.calls.some(([query]) => query.end_user === 'wx_8812'),
  )
})

it('explains a failed call in its detail panel', async () => {
  await renderPage('/settings/model-gateway?tab=logs')
  const row = await waitFor(() =>
    labelled<HTMLButtonElement>(
      Array.from(document.querySelectorAll('button[aria-pressed]'))
        .map((element) => element.getAttribute('aria-label'))
        .find((label) => label?.includes('support-bot')) ?? '__none__',
    ),
  )
  await click(row)

  await waitFor(() => pageText().includes('Over the requests or tokens'))
  expect(pageText()).toContain('Not forwarded')
  expect(pageText()).toContain('POST /v1/chat/completions')
  expect(pageText()).toContain(
    'The gateway does not store request or response bodies.',
  )
})

it('opens a key in the detail panel and rotates its secret with a grace period', async () => {
  await renderPage('/settings/model-gateway?tab=keys')
  const row = await waitFor(() =>
    document.querySelector<HTMLButtonElement>('button[aria-pressed="false"]'),
  )
  await click(row)
  await waitFor(() => pageText().includes('Limits and details'))

  expect(pageText()).toContain(
    'whole connection, including models opened later',
  )
  expect(pageText()).toContain('qwen-flash, qwen-plus')
  expect(pageText()).toContain('1 model deleted')
  expect(mocks.usage).toHaveBeenCalledWith(
    expect.objectContaining({ group_by: 'day', key_id: 'k1' }),
    expect.anything(),
  )

  mocks.rotateKey.mockResolvedValue({
    ...gatewayKey({
      id: 'k1',
      name: 'support-bot',
      rotated_at: '2026-11-25T10:00:00Z',
      previous_key_expires_at: '2026-11-26T10:00:00Z',
    }),
    key: PLAINTEXT,
  })
  await click(button('Rotate')!)
  await waitFor(() => pageText().includes('Rotate "support-bot"'))
  expect(pageText()).toContain('Keep the old secret for')
  // The dialog has its own Rotate button; it is the last one on the page.
  const confirm = [...document.querySelectorAll('button')]
    .filter((item) => item.textContent?.trim() === 'Rotate')
    .at(-1)
  await click(confirm!)
  await waitFor(() => mocks.rotateKey.mock.calls.length > 0)

  // The same key, a new secret, and a day for callers to switch.
  expect(mocks.rotateKey).toHaveBeenCalledWith('k1', 86_400)
  await waitFor(() => pageText().includes('The old secret works until'))
  expect(pageText()).toContain(PLAINTEXT)
})
