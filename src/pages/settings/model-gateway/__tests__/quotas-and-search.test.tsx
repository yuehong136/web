// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClientProvider } from '@tanstack/react-query'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type {
  GatewayCatalog,
  GatewayKey,
  GatewayLog,
  GatewayOverview,
  GatewayWebSearchTrial,
} from '@/api/model-gateway'
import { createQueryClient } from '@/lib/query-client'
import { setProductLanguage } from '@/locales/i18n'
import { ModelGatewayPage } from '@/pages/settings/model-gateway'

const mocks = vi.hoisted(() => ({
  getCatalog: vi.fn(),
  updateSettings: vi.fn(),
  tryWebSearch: vi.fn(),
  getOverview: vi.fn(),
  listKeys: vi.fn(),
  queryLogs: vi.fn(),
  querySessions: vi.fn(),
  usage: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
  notify: vi.fn(),
}))
vi.mock('@/api/model-gateway', async (original) => ({
  ...(await original<typeof import('@/api/model-gateway')>()),
  modelGatewayAPI: {
    getCatalog: mocks.getCatalog,
    updateSettings: mocks.updateSettings,
    tryWebSearch: mocks.tryWebSearch,
    getOverview: mocks.getOverview,
    listKeys: mocks.listKeys,
    queryLogs: mocks.queryLogs,
    querySessions: mocks.querySessions,
    usage: mocks.usage,
  },
}))
vi.mock('@/lib/toast', () => ({
  toast: { success: mocks.success, error: mocks.error },
}))

const HOUR = 3_600_000
const catalog: GatewayCatalog = {
  new_models_enabled: true,
  model_routes: [],
  web_search: {
    provider: 'tavily',
    api_base: null,
    max_results: 4,
    has_api_key: true,
  },
  connections: [],
  models: [],
}
const overview: GatewayOverview = {
  base_url: 'http://127.0.0.1:9390/v1',
  listen_port: 9390,
  data_plane: 'up',
  counts: { providers: 0, callable_models: 0, active_keys: 1 },
  window: {
    start: '2026-11-26T12:00:00+00:00',
    end: '2026-12-03T12:00:00+00:00',
    days: 7,
  },
  totals: {
    requests: 0,
    errors: 0,
    prompt_tokens: 0,
    completion_tokens: 0,
    total_tokens: 0,
    usage_unknown: 0,
    first_token_p50_ms: null,
  },
  previous_requests: 0,
  errors_by_code: [],
  bucket: 'day',
  series: [],
  top_models: [],
  top_keys: [],
  recent_errors: [],
}
const key = (extra: Partial<GatewayKey> = {}): GatewayKey => ({
  id: 'k1',
  name: 'laptop',
  description: null,
  tags: null,
  redacted_key: 'sk-mrag-aaaaaaaa…',
  status: 'active',
  expires_at: null,
  allow_all_models: true,
  allowed_instance_ids: [],
  allowed_model_ids: [],
  rpm_limit: null,
  tpm_limit: null,
  max_parallel_requests: null,
  quotas: [],
  last_used_at: null,
  create_time: 1,
  update_time: 1,
  ...extra,
})
const log: GatewayLog = {
  id: 'req_1',
  key_id: 'k1',
  key_name: 'laptop',
  model: 'qwen-max',
  gateway_model_id: null,
  upstream_model_id: 'a'.repeat(32),
  upstream_model_name: 'qwen-max',
  endpoint: 'messages',
  stream: true,
  status_code: 200,
  error_type: null,
  error_code: null,
  prompt_tokens: 915,
  completion_tokens: 177,
  total_tokens: 1092,
  usage_source: 'reported',
  started_at: '2026-12-03T08:41:55Z',
  first_token_ms: 420,
  duration_ms: 5100,
  end_user: null,
  client_ip: '10.0.0.1',
  client: 'Claude Code',
  client_version: '2.1.335',
  session_id: 'c0ffee00-1111-2222-3333-444455556666',
  usage_details: { web_search_requests: 2 },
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
const field = (id: string) => document.querySelector<HTMLInputElement>(`#${id}`)

async function renderPage(entry: string) {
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
  mocks.listKeys.mockResolvedValue([])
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
  container.remove()
  vi.unstubAllGlobals()
})

it('shows the quota of a key that is nearest its end in the list and every quota, with its reset, in the details', async () => {
  mocks.listKeys.mockResolvedValue([
    key({
      quotas: [
        // Opened by a call two and a half hours ago.
        {
          window: '5h',
          unit: 'tokens',
          limit: 2_000_000,
          used: 1_600_000,
          remaining: 400_000,
          resets_at: new Date(Date.now() + 2.5 * HOUR).toISOString(),
        },
        {
          window: 'week',
          unit: 'tokens',
          limit: 30_000_000,
          used: 3_000_000,
          remaining: 27_000_000,
          resets_at: new Date(Date.now() + 72 * HOUR).toISOString(),
        },
        // The same week has a budget for what the calls cost.
        {
          window: 'week',
          unit: 'usd',
          limit: 50,
          used: 12.5,
          remaining: 37.5,
          resets_at: new Date(Date.now() + 72 * HOUR).toISOString(),
        },
      ],
    }),
    key({
      id: 'k2',
      name: 'idle',
      // No call has opened this key's five-hour window yet.
      quotas: [
        {
          window: '5h',
          unit: 'tokens',
          limit: 500_000,
          used: 0,
          remaining: 500_000,
          resets_at: null,
        },
      ],
    }),
    key({ id: 'k3', name: 'free' }),
  ])
  await renderPage('/settings/model-gateway?tab=keys')
  const rows = await waitFor(() => {
    const found = Array.from(document.querySelectorAll('tbody tr'))
    return found.length === 3 ? found : null
  })
  // The bar under the text repeats it for screen readers; the text itself is what is compared.
  const cells = rows.map((row) => {
    const cell = row.querySelectorAll('td')[2]
    return (cell.querySelector('.tabular-nums') ?? cell).textContent ?? ''
  })
  expect(cells).toEqual([
    '5 hours 1.6M / 2M · 2 more',
    '5 hours 0 / 500K',
    'No quota',
  ])

  await click(rows[0].querySelector<HTMLButtonElement>('button[aria-pressed]')!)
  const usage = await waitFor(() =>
    document.querySelector('[aria-labelledby="gateway-key-usage"]'),
  )
  const quotas = Array.from(usage.querySelectorAll('li')).map((item) =>
    (item.textContent ?? '').replace(/\s+/g, ' '),
  )
  expect(quotas[0]).toContain('5 hours 1.6M / 2M')
  expect(quotas[0]).toContain('Resets in 2.5 hr')
  expect(quotas[1]).toContain('This week 3M / 30M')
  expect(quotas[1]).toContain('Resets in 3 days')
  expect(quotas[2]).toContain('This week $12.50 / $50.00')
  expect(pageText()).toContain(
    '2,000,000 every 5 hours · 30,000,000 per week · $50.00 per week',
  )

  await click(rows[1].querySelector<HTMLButtonElement>('button[aria-pressed]')!)
  await waitFor(() => pageText().includes('Starts with the next call'))
})

it('tries the saved search service with its stored key and saves a change without sending the key back', async () => {
  const found: GatewayWebSearchTrial = {
    ok: true,
    error_code: null,
    detail: '',
    duration_ms: 840,
    results: [
      {
        title: 'Conformance suite',
        url: 'https://www.example.org/suite',
        snippet: 'The suite checks a gateway.',
        date: '2026-11-30',
      },
      {
        title: '',
        url: 'https://blog.example.com/notes',
        snippet: '',
        date: null,
      },
    ],
  }
  mocks.tryWebSearch.mockResolvedValue(found)
  mocks.updateSettings.mockImplementation(async () => catalog)
  const router = await renderPage('/settings/model-gateway?tab=models')
  await click(await waitFor(() => button('Web search · Tavily')))
  expect(
    new URLSearchParams(router.state.location.search).get('websearch'),
  ).toBe('1')
  const keyField = await waitFor(() => field('gateway-search-key'))
  // The key is not sent to the page; the field says one is kept.
  expect([keyField.value, keyField.placeholder]).toEqual([
    '',
    'Saved; leave empty to keep it',
  ])

  await typeInto(field('gateway-search-query')!, 'gateway conformance')
  await click(button('Try it')!)
  await waitFor(() => pageText().includes('2 results in'))
  expect(mocks.tryWebSearch).toHaveBeenCalledWith({
    provider: 'tavily',
    max_results: 4,
    query: 'gateway conformance',
  })
  const trial = document.querySelector('[data-testid="search-trial"]')!
  expect(
    Array.from(trial.querySelectorAll('li')).map((item) => item.textContent),
  ).toEqual([
    'Conformance suiteexample.org · 2026-11-30',
    'https://blog.example.com/notesblog.example.com',
  ])

  await typeInto(field('gateway-search-results')!, '8')
  await click(button('Save')!)
  await waitFor(() => mocks.updateSettings.mock.calls.length > 0)
  expect(mocks.updateSettings).toHaveBeenCalledWith({
    web_search: { provider: 'tavily', max_results: 8 },
  })
  await waitFor(
    () => !new URLSearchParams(router.state.location.search).has('websearch'),
  )
})

it('says why a search did not run, in the words of the service', async () => {
  mocks.tryWebSearch.mockResolvedValue({
    ok: false,
    error_code: 'unavailable',
    detail: 'AuthenticationError (401): Unauthorized: invalid API key',
    results: [],
    duration_ms: 120,
  })
  await renderPage('/settings/model-gateway?tab=models&websearch=1')
  await click(await waitFor(() => button('Try it')))

  const alert = await waitFor(() =>
    document.querySelector('[data-testid="search-trial"] [role="alert"]'),
  )
  expect(alert.textContent).toBe(
    'The search did not run: the service cannot be used right now.AuthenticationError (401): Unauthorized: invalid API key',
  )
})

it('offers to set a search service up where none is, and saves that there is none', async () => {
  const off = { ...catalog, web_search: null }
  mocks.getCatalog.mockResolvedValue(off)
  mocks.updateSettings.mockImplementation(async () => off)
  await renderPage('/settings/model-gateway?tab=models')
  await click(await waitFor(() => button('Web search · not set up')))

  await waitFor(() => pageText().includes('is told it cannot'))
  // Nothing to fill in and nothing to try while it is off.
  expect([field('gateway-search-key'), button('Try it')]).toEqual([
    null,
    undefined,
  ])
  await click(button('Save')!)
  await waitFor(() => mocks.updateSettings.mock.calls.length > 0)
  expect(mocks.updateSettings).toHaveBeenCalledWith({ web_search: null })
})

it('has no search service to offer on a server that runs no searches', async () => {
  const { web_search: _none, ...older } = catalog
  mocks.getCatalog.mockResolvedValue(older)
  await renderPage('/settings/model-gateway?tab=models')

  await waitFor(() => pageText().includes('New models'))
  expect(pageText()).not.toContain('Web search')
})

it('shows in the details of a call how many searches the gateway ran for it', async () => {
  await renderPage('/settings/model-gateway?tab=logs')
  await click(
    await waitFor(() =>
      document.querySelector<HTMLButtonElement>('tbody button[aria-pressed]'),
    ),
  )

  await waitFor(() => pageText().includes('Web searches'))
  expect(pageText()).toContain('2 run by the gateway')
})

it('says so when the searches of a call were run by the model’s own service', async () => {
  // Codex declares the Responses API’s own search tool, which the service runs.
  mocks.queryLogs.mockResolvedValue({
    items: [
      {
        ...log,
        endpoint: 'responses',
        client: 'Codex',
        usage_details: { web_search_requests: 3, web_search_by: 'service' },
      },
    ],
    total: 1,
    page: 1,
    page_size: 20,
  })
  await renderPage('/settings/model-gateway?tab=logs')
  await click(
    await waitFor(() =>
      document.querySelector<HTMLButtonElement>('tbody button[aria-pressed]'),
    ),
  )

  await waitFor(() => pageText().includes('Web searches'))
  expect(pageText()).toContain('3 run by the model’s service')
  expect(pageText()).not.toContain('run by the gateway')
})

it('breaks out hosted images without rendering tool output', async () => {
  mocks.queryLogs.mockResolvedValue({
    items: [
      {
        ...log,
        endpoint: 'responses',
        cost: 0.04,
        usage_details: {
          generated_images: 2,
          image_generation: {
            model: 'gpt-image-2.6-sunburst',
            total_tokens: 824,
            cost_usd: '0.032',
            result: 'private-output',
          },
        },
      },
    ],
    total: 1,
    page: 1,
    page_size: 20,
  })
  await renderPage('/settings/model-gateway?tab=logs')
  await click(
    await waitFor(() =>
      document.querySelector<HTMLButtonElement>('tbody button[aria-pressed]'),
    ),
  )
  await waitFor(() => pageText().includes('Images generated'))
  expect(pageText()).toContain('gpt-image-2.6-sunburst')
  expect(pageText()).toContain('824')
  expect(pageText()).toContain('$0.032')
  expect(pageText()).toContain('Total known cost')
  expect(pageText()).not.toContain('private-output')
})
