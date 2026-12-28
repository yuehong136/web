// @vitest-environment jsdom
import { act, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClientProvider } from '@tanstack/react-query'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { APIError } from '@/api/client-types'
import type {
  GatewayCatalog,
  GatewayCatalogModel,
  GatewayKeyCreated,
  GatewayLog,
  GatewayLogQuery,
  GatewayOverview,
  GatewaySession,
} from '@/api/model-gateway'
import { createQueryClient } from '@/lib/query-client'
import { setProductLanguage } from '@/locales/i18n'
import { ModelGatewayPage } from '@/pages/settings/model-gateway'
import { KeyCreatedDialog } from '../components/key-created-dialog'

const modelId = (value: number) => value.toString(16).padStart(32, '0')

const mocks = vi.hoisted(() => ({
  getCatalog: vi.fn(),
  updateSettings: vi.fn(),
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

const PLAINTEXT = `sk-mrag-${'a'.repeat(32)}-${'S'.repeat(43)}`

const model = (
  id: number,
  name: string,
  extra: Partial<GatewayCatalogModel> = {},
): GatewayCatalogModel => ({
  model_id: modelId(id),
  model_name: name,
  provider: 'Tongyi-Qianwen',
  instance_id: 'tq',
  instance_name: 'default',
  model_types: ['chat'],
  servable_types: ['chat'],
  endpoints: ['chat.completions', 'messages', 'responses'],
  supports_vision: false,
  state: 'callable',
  reason: null,
  enabled: true,
  enabled_by_default: true,
  call_name: name,
  names: [name, `Tongyi-Qianwen/${name}`],
  alias: null,
  preferred: false,
  shares_name: false,
  description: null,
  rpm_limit: null,
  tpm_limit: null,
  max_parallel_requests: null,
  requests_7d: 0,
  ...extra,
})

const catalog: GatewayCatalog = {
  new_models_enabled: true,
  model_routes: [
    { pattern: 'claude-opus*', model: 'qwen-max' },
    { pattern: 'claude-*', model: 'qwen-flash' },
  ],
  connections: [
    { instance_id: 'tq', instance_name: 'default', provider: 'Tongyi-Qianwen' },
    { instance_id: 'ds', instance_name: 'default', provider: 'DeepSeek' },
  ],
  models: [
    // Chat completions only: Claude Code can use it, Codex cannot.
    model(11, 'deepseek-chat', {
      provider: 'DeepSeek',
      instance_id: 'ds',
      endpoints: ['chat.completions', 'messages'],
      names: ['deepseek-chat', 'DeepSeek/deepseek-chat'],
    }),
    model(12, 'qwen-max'),
    model(13, 'qwen-flash'),
  ],
}

const log = (extra: Partial<GatewayLog> = {}): GatewayLog => ({
  id: 'req_1',
  key_id: 'k1',
  key_name: 'laptop',
  model: 'claude-opus-5-5',
  gateway_model_id: null,
  upstream_model_id: modelId(12),
  upstream_model_name: 'qwen-max',
  endpoint: 'messages',
  stream: true,
  status_code: 200,
  error_type: null,
  error_code: null,
  prompt_tokens: 1200,
  completion_tokens: 80,
  total_tokens: 1280,
  usage_source: 'reported',
  started_at: '2026-12-03T08:41:55Z',
  first_token_ms: 420,
  duration_ms: 2100,
  end_user: null,
  client_ip: '10.0.0.1',
  client: 'Claude Code',
  client_version: '2.1.334',
  session_id: 'c0ffee00-1111-2222-3333-444455556666',
  ...extra,
})

const overview: GatewayOverview = {
  base_url: 'http://127.0.0.1:9390/v1',
  listen_port: 9390,
  data_plane: 'up',
  counts: { providers: 2, callable_models: 3, active_keys: 1 },
  window: {
    start: '2026-11-26T12:00:00+00:00',
    end: '2026-12-03T12:00:00+00:00',
    days: 7,
  },
  totals: {
    requests: 10,
    errors: 0,
    prompt_tokens: 1000,
    completion_tokens: 500,
    total_tokens: 1500,
    usage_unknown: 0,
    first_token_p50_ms: 620,
  },
  previous_requests: 8,
  errors_by_code: [],
  bucket: 'day',
  series: [{ start: '2026-12-03T00:00:00+00:00', requests: 10, errors: 0 }],
  top_models: [],
  top_keys: [],
  recent_errors: [],
}

const created: GatewayKeyCreated = {
  id: 'k9',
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
  key: PLAINTEXT,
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
const sample = (id: string) =>
  document.querySelector(`[data-testid="code-sample-${id}"]`)?.textContent ?? ''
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
const queries = (): GatewayLogQuery[] =>
  mocks.queryLogs.mock.calls.map(([query]) => query)

async function render(element: ReactNode, entry = '/settings/model-gateway') {
  const client = createQueryClient({ notifyMutationError: mocks.notify })
  const router = createMemoryRouter(
    [{ path: '/settings/model-gateway', element }],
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
const renderPage = (entry?: string) => render(<ModelGatewayPage />, entry)

/** Answers a log query the way the server does: by the client it asks for. */
const servingCallsOf = (...clients: string[]) =>
  mocks.queryLogs.mockImplementation(async (query: GatewayLogQuery) => {
    const items =
      query.client === undefined
        ? [log()]
        : clients.includes(query.client)
          ? [log({ client: query.client })]
          : []
    return { items, total: items.length, page: 1, page_size: query.page_size }
  })

beforeEach(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  // Log queries start at the current minute, which is part of their key: a
  // render after the minute turns would ask again. Only the clock stands still.
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-14T10:00:30Z'))
  vi.clearAllMocks()
  mocks.getCatalog.mockResolvedValue(catalog)
  mocks.listKeys.mockResolvedValue([])
  mocks.getOverview.mockResolvedValue(overview)
  servingCallsOf()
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
  vi.useRealTimers()
})

it('shows on the overview which coding agents have called, and sets one up in steps', async () => {
  servingCallsOf('Claude Code')
  await renderPage()
  await waitFor(() => pageText().includes('Coding agents'))
  // Each client is asked about by the name it is logged under.
  await waitFor(() => pageText().includes('Last call'))
  expect(pageText()).toContain('Claude Code2.1.334')
  expect(pageText()).toContain('No calls yet')
  expect(
    queries()
      .map((query) => query.client)
      .sort(),
  ).toEqual(['Claude Code', 'Codex'])
  expect(queries().every((query) => query.page_size === 1)).toBe(true)

  await click(labelled('Set up Claude Code')!)
  await waitFor(() => pageText().includes('Set up a coding agent'))
  // One command comes first: the script's address names the client and the model, the key rides in the environment.
  expect(sample('shell')).toBe(
    "curl -fsSL 'http://127.0.0.1:9390/claude-code/install.sh?model=deepseek-chat' | GATEWAY_API_KEY='sk-mrag-…' sh",
  )
  await click(button('Windows')!)
  expect(sample('powershell')).toBe(
    "$env:GATEWAY_API_KEY = 'sk-mrag-…'; irm 'http://127.0.0.1:9390/claude-code/install.ps1?model=deepseek-chat' | iex",
  )
  // The file to write by hand is the third way.
  await click(button('settings.json')!)
  const settings = JSON.parse(sample('settings'))
  expect(settings.env).toMatchObject({
    ANTHROPIC_BASE_URL: 'http://127.0.0.1:9390/claude-code',
    ANTHROPIC_AUTH_TOKEN: 'sk-mrag-…',
    // Every callable chat model is offered; the first one is preselected.
    ANTHROPIC_MODEL: 'deepseek-chat',
    ANTHROPIC_DEFAULT_HAIKU_MODEL: 'deepseek-chat',
    CLAUDE_CODE_ENABLE_GATEWAY_MODEL_DISCOVERY: '1',
  })
  // Without a real key there is nothing to hand to CC Switch.
  expect(pageText()).toContain('Replace sk-mrag-… with your key')
  expect(button('Import into CC Switch')).toBeUndefined()
  expect(
    document.querySelector('[data-testid="client-seen-claude-code"]')
      ?.textContent,
  ).toContain('Connected: Claude Code 2.1.334 · qwen-max')

  // Codex only speaks Responses: the chat-completions-only model is not offered.
  await click(button('Codex')!)
  await waitFor(() => sample('shell').includes('/codex/install.sh'))
  expect(sample('shell')).toBe(
    "curl -fsSL 'http://127.0.0.1:9390/codex/install.sh?model=qwen-max&name=Cairvo' | GATEWAY_API_KEY='sk-mrag-…' sh",
  )
  await click(button('config.toml')!)
  expect(sample('config')).toContain('model = "qwen-max"')
  expect(sample('config')).toContain(
    'base_url = "http://127.0.0.1:9390/codex/v1"',
  )
  // Written by hand, the key stays out of the file and its variable is named.
  expect(sample('config')).toContain('env_key = "GATEWAY_API_KEY"')
  expect(pageText()).toContain('set the variable GATEWAY_API_KEY to your key')
  expect(
    document.querySelector('[data-testid="client-seen-codex"]')?.textContent,
  ).toContain('No call from Codex yet')
})

it('does not take a call for a client the server never named', async () => {
  // An older server ignores the client filter and answers with any call.
  mocks.queryLogs.mockResolvedValue({
    items: [log({ client: undefined, client_version: undefined })],
    total: 1,
    page: 1,
    page_size: 1,
  })
  await renderPage()
  await waitFor(() => pageText().includes('Coding agents'))
  await waitFor(() => queries().length >= 2)
  await flush()
  expect(pageText()).not.toContain('Last call')
  expect(pageText().match(/No calls yet/g)).toHaveLength(2)
})

it('hands a new key over with the full configuration of each coding agent', async () => {
  await render(
    <KeyCreatedDialog created={created} catalog={catalog} onClose={() => {}} />,
  )
  await waitFor(() => pageText().includes('Coding agents'))
  await click(button('Claude Code')!)
  // The command is ready to paste, with this key in it.
  await waitFor(() => sample('shell').includes('/claude-code/install.sh'))
  expect(sample('shell')).toContain(`GATEWAY_API_KEY='${PLAINTEXT}' sh`)
  expect(sample('shell').split('|')[0]).not.toContain(PLAINTEXT)
  await click(button('settings.json')!)
  expect(JSON.parse(sample('settings')).env).toMatchObject({
    ANTHROPIC_BASE_URL: 'http://127.0.0.1:9390/claude-code',
    ANTHROPIC_AUTH_TOKEN: PLAINTEXT,
  })
  expect(button('Import into CC Switch')).toBeDefined()
  expect(pageText()).not.toContain('with your key')
  // Only this key's calls count as the client getting through.
  await waitFor(() => queries().some((query) => query.key_id === 'k9'))
  expect(queries().at(-1)).toMatchObject({
    key_id: 'k9',
    client: 'Claude Code',
    page_size: 1,
  })
  expect(pageText()).toContain('No call from Claude Code with this key yet')

  await click(button('Back to the key')!)
  expect(
    document.querySelector('[data-testid="revealed-key"]')?.textContent,
  ).toBe(PLAINTEXT)
})

it.each([
  ['Google Cloud', 'gemini-omni-1.2-flash', '1280x720'],
  ['Kling', 'kling-4.5-preview', '854x480'],
])(
  'limits a new key’s media examples to its callable %s grants and never borrows chat from the tenant',
  async (provider, model_name, size) => {
    const video = model(77, 'clip-alias', {
      provider,
      model_name,
      model_types: ['video_generation'],
      servable_types: ['video_generation'],
      endpoints: ['videos'],
    })
    const image = model(78, 'ungranted-image', {
      provider: 'Gemini',
      model_types: ['image_generation'],
      servable_types: ['image_generation'],
      endpoints: ['images.generations', 'images.edits'],
    })
    await render(
      <KeyCreatedDialog
        created={{
          ...created,
          allow_all_models: false,
          allowed_model_ids: [video.model_id],
        }}
        catalog={{ ...catalog, models: [...catalog.models, image, video] }}
        onClose={() => {}}
      />,
    )
    const media = await waitFor(() => document.querySelector('details'))
    await click(media.querySelector('summary')!)
    expect(media.textContent).toContain('Video generation')
    expect(media.textContent).not.toContain('Image generation')
    expect(pageText()).not.toContain('ungranted-image')
    expect(pageText()).not.toContain('qwen-max')
    expect(
      Array.from(document.querySelectorAll('[role="radio"]')).filter(
        (item) => item.textContent === 'Python' && !media.contains(item),
      ),
    ).toHaveLength(0)
    for (const language of ['Python', 'curl', 'Node.js']) {
      await click(
        Array.from(media.querySelectorAll('button')).find(
          (item) => item.textContent?.trim() === language,
        )!,
      )
      const text = media.querySelector('pre')?.textContent ?? ''
      expect(text).toContain('clip-alias')
      expect(text).toContain('/v1/videos')
      expect(text).toContain('"seconds":5')
      expect(text).toContain('Idempotency-Key')
      expect(text).toContain('VIDEO_REQUEST_ID')
      expect(text).toContain('succeeded')
      expect(text).toContain('copy_failed')
      expect(text).toContain('120')
      expect(text).toContain('"size":"' + size + '"')
      expect(text).toContain('/content')
      expect(text).toContain('output.mp4')
      expect(text).not.toContain(PLAINTEXT)
    }
  },
)

it('edits the model routes: tries a name, reorders, removes and saves them', async () => {
  mocks.updateSettings.mockResolvedValue({ ...catalog, model_routes: [] })
  await renderPage('/settings/model-gateway?tab=models')
  await click(await waitFor(() => button('Model routes · 2 rules')))
  await waitFor(() => pageText().includes('Try a name'))
  const answer = () =>
    document.querySelector('[data-testid="route-answer"]')?.textContent
  const probe = document.querySelector<HTMLInputElement>(
    '#gateway-route-probe',
  )!

  await typeInto(probe, 'claude-opus-5-5')
  expect(answer()).toBe('qwen-max answers (rule claude-opus*).')
  await typeInto(probe, 'Tongyi-Qianwen/qwen-max')
  expect(answer()).toContain('is a call name here')
  await typeInto(probe, 'gemini-pro')
  expect(answer()).toContain('No rule matches')

  // The order is part of the rules: with the wide one first, it takes every Claude name.
  await click(labelled('Move claude-* up')!)
  await typeInto(probe, 'claude-opus-5-5')
  expect(answer()).toBe('qwen-flash answers (rule claude-*).')
  await click(labelled('Remove claude-opus*')!)

  // A rule without a model is not sent.
  await click(button('Add gpt-*')!)
  await click(button('Save')!)
  expect(pageText()).toContain('Choose the model that answers.')
  expect(mocks.updateSettings).not.toHaveBeenCalled()
  await click(labelled('Remove gpt-*')!)

  await click(button('Save')!)
  await waitFor(() => mocks.updateSettings.mock.calls.length > 0)
  expect(mocks.updateSettings).toHaveBeenCalledWith({
    model_routes: [{ pattern: 'claude-*', model: 'qwen-flash' }],
  })
  await waitFor(() => button('Model routes'))
  expect(pageText()).not.toContain('Try a name')
})

it('opens the model routes from a link and says when a rule points nowhere', async () => {
  mocks.updateSettings.mockRejectedValue(
    new APIError(400, 'HTTP_ERROR', 'No model is called'),
  )
  const router = await renderPage('/settings/model-gateway?tab=models&routes=1')
  await waitFor(() => pageText().includes('Try a name'))
  await click(button('Save')!)
  await waitFor(() => pageText().includes('A rule points to a model'))
  // The server's own text is not shown.
  expect(pageText()).not.toContain('No model is called')

  await click(button('Cancel')!)
  await waitFor(() => !pageText().includes('Try a name'))
  expect(router.state.location.search).toBe('?tab=models')
})

it('lists each call with its client and follows one session through the log', async () => {
  servingCallsOf('Codex')
  const router = await renderPage(
    '/settings/model-gateway?tab=logs&client=Codex',
  )
  await waitFor(() => pageText().includes('laptop'))
  expect(queries()[0]).toMatchObject({ client: 'Codex' })
  expect(pageText()).toContain('Codex 2.1.334')

  await click(
    document.querySelector<HTMLButtonElement>('tbody button[aria-pressed]')!,
  )
  await waitFor(() => pageText().includes('View the calls of this session'))
  expect(pageText()).toContain('c0ffee00-1111-2222-3333-444455556666')
  await click(button('View the calls of this session')!)
  await waitFor(() =>
    queries().some(
      (query) => query.session_id === 'c0ffee00-1111-2222-3333-444455556666',
    ),
  )
  const params = new URLSearchParams(router.state.location.search)
  expect(params.get('session')).toBe('c0ffee00-1111-2222-3333-444455556666')
  expect(params.get('range')).toBe('30')
  // The session filter shows as a chip; the client filter gave way to it.
  expect(queries().at(-1)?.client).toBeUndefined()
  expect(pageText()).toContain('…55556666')
})

const session = (extra: Partial<GatewaySession> = {}): GatewaySession => ({
  session_id: 'c0ffee00-1111-2222-3333-444455556666',
  key_id: 'k1',
  key_name: 'laptop',
  client: 'Claude Code',
  client_version: '2.1.335',
  started_at: '2026-12-03T08:40:20Z',
  last_at: '2026-12-03T08:41:55Z',
  requests: 4,
  errors: 1,
  prompt_tokens: 28_000,
  completion_tokens: 400,
  total_tokens: 28_400,
  cache_read_input_tokens: 14_000,
  cost: 0.0123,
  duration_ms: 9_200,
  models: ['qwen-flash', 'qwen-max'],
  ...extra,
})

it('sums the request log up by client session and opens a session as its calls', async () => {
  mocks.querySessions.mockResolvedValue({
    items: [
      session(),
      session({
        session_id: 'single-call',
        client: null,
        client_version: null,
        started_at: '2026-12-03T08:00:00Z',
        last_at: '2026-12-03T08:00:00Z',
        requests: 1,
        errors: 0,
        cache_read_input_tokens: 0,
        cost: null,
        models: [],
      }),
    ],
    total: 2,
    page: 1,
    page_size: 20,
  })
  const router = await renderPage(
    '/settings/model-gateway?tab=logs&session=stale&client=Claude%20Code',
  )
  // From the calls to the sessions: the window and the client filter carry over, one session's filter does not.
  await click(await waitFor(() => button('Sessions')))
  await waitFor(() => mocks.querySessions.mock.calls.length > 0)
  const params = () => new URLSearchParams(router.state.location.search)
  expect([params().get('view'), params().get('session')]).toEqual([
    'sessions',
    null,
  ])
  const asked = mocks.querySessions.mock.calls.at(-1)![0]
  expect(asked).toMatchObject({ page: 1, page_size: 20, client: 'Claude Code' })
  expect(Object.keys(asked).sort()).toEqual([
    'client',
    'page',
    'page_size',
    'start',
  ])

  const rows = () =>
    Array.from(document.querySelectorAll('tbody tr')).map((row) =>
      Array.from(row.querySelectorAll('td')).map(
        (cell) => cell.textContent ?? '',
      ),
    )
  await waitFor(() => rows().length === 2)
  const [first, second] = rows()
  expect(first.slice(1, 8)).toEqual([
    'Claude Code 2.1.335…55556666',
    'laptop',
    'qwen-flash, qwen-max',
    '4 calls · 1 failed',
    // Half of the prompt came from the upstream's cache.
    '28.4K · 50% cached',
    '$0.0123',
    '1.6 min',
  ])
  // A client that named a session and nothing else, with one unpriced call.
  expect(second.slice(1, 8)).toEqual([
    'Unrecognized client…gle-call',
    'laptop',
    '—',
    '1 call',
    '28.4K',
    '—',
    '—',
  ])

  await click(
    document.querySelector<HTMLButtonElement>('tbody tr button[aria-label]')!,
  )
  await waitFor(() =>
    queries().some(
      (query) => query.session_id === 'c0ffee00-1111-2222-3333-444455556666',
    ),
  )
  expect([
    params().get('view'),
    params().get('session'),
    params().get('key'),
  ]).toEqual([null, 'c0ffee00-1111-2222-3333-444455556666', 'k1'])
  expect(queries().at(-1)).toMatchObject({
    key_id: 'k1',
    client: 'Claude Code',
  })
})

it('says so when the server does not sum sessions up yet', async () => {
  mocks.querySessions.mockRejectedValue(
    new APIError(404, 'HTTP_ERROR', 'Not Found'),
  )
  await renderPage('/settings/model-gateway?tab=logs&view=sessions')

  await waitFor(() =>
    pageText().includes('This server does not sum sessions up yet'),
  )
  // The way back to the calls stays.
  expect(button('Calls')).toBeDefined()
})
