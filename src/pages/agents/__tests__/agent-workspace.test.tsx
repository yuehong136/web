import * as React from 'react'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import AgentsPage from '../index'
import { APIError } from '@/api/client-types'
import '../components/import-agent-dialog'
import { changeLanguage } from '@/locales/i18n'
import { useAuthStore } from '@/stores/auth'
import { useCollectionViewStore } from '@/stores/collection-view'
import { DEFAULT_APPEARANCE, setAppearance } from '@/themes/appearance'
import { AgentCanvasType, type AgentFlow } from '@/types/agent'
import { stubNativeDialog } from '@/components/ui/__tests__/native-dialog'
const mock = vi.hoisted(() => ({
  list: vi.fn(),
  refetch: vi.fn(),
  setAgent: vi.fn(),
  deleteAgent: vi.fn(),
  setOptions: vi.fn(),
  failed: false,
}))
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock('@/hooks/use-team-request', () => ({
  useFetchJoinedTeams: () => ({
    joinedTeams: [
      { tenant_id: 'luna', nickname: 'Luna', role: 'normal' },
      { tenant_id: 'pending', nickname: 'Invitation', role: 'invite' },
    ],
  }),
}))
vi.mock('@/hooks/use-agent-request', () => ({
  useFetchAgentList: (parameters: unknown) => mock.list(parameters),
  useFetchAgentTags: () => ({ data: [] }),
  useSetAgent: (options: unknown) => {
    mock.setOptions(options)
    return { setAgent: mock.setAgent, isLoading: false }
  },
  useDeleteAgent: () => ({ deleteAgent: mock.deleteAgent, isLoading: false }),
}))
vi.mock('../hooks/use-rename-agent', () => ({
  useRenameAgent: () => ({ rename: vi.fn(), isLoading: false }),
}))
// It asks for reliable runs by itself and has tests of its own.
vi.mock('../components/run-history-note', () => ({ default: () => null }))
vi.mock('@/lib/toast', () => ({ toast }))
const flow: AgentFlow = {
  id: 'flow-one',
  title: 'Research',
  description: 'Research workflow',
  canvas_type: AgentCanvasType.AGENT,
  dsl: {
    components: {},
    graph: { nodes: [], edges: [] },
    history: [],
    messages: [],
    reference: [],
    globals: {},
    retrieval: [],
  },
  create_time: 1000,
  update_time: 1000,
  user_id: 'user-one',
  permission: 'me',
}
let root: Root
let container: HTMLDivElement
let nativeDialog: ReturnType<typeof stubNativeDialog>
const click = (element: HTMLElement) => act(async () => element.click())
const button = (text: string, scope: ParentNode = document) =>
  [...scope.querySelectorAll<HTMLButtonElement>('button')].find(
    (element) => element.textContent === text,
  )!
const settle = (ms = 20) =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms))
  })
/** Typing in the search box runs once it pauses. */
const typingPause = () => settle(350)
const type = (input: HTMLInputElement, value: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
async function render(address = '/agents') {
  const router = createMemoryRouter(
    [
      { path: '/agents', element: <AgentsPage /> },
      { path: '*', element: <h1>Editor</h1> },
    ],
    { initialEntries: [address] },
  )
  await act(async () =>
    root.render(
      <QueryClientProvider client={new QueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    ),
  )
  await settle()
  return router
}
const originalUser = useAuthStore.getState().user
const owner = {
  id: 'user-one',
  tenant_id: 'user-one',
  email: '',
  username: 'user-one',
  is_active: true,
  created_at: '',
  updated_at: '',
}

beforeEach(async () => {
  useAuthStore.setState({ user: owner })
  nativeDialog = stubNativeDialog()
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  vi.stubGlobal('matchMedia', () =>
    Object.assign(new EventTarget(), { matches: false }),
  )
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    callback(0)
    return 1
  })
  vi.clearAllMocks()
  mock.list.mockImplementation(() => ({
    agents: [flow],
    total: 7,
    isLoading: false,
    isError: false,
    refetch: mock.refetch,
  }))
  mock.setAgent.mockResolvedValue(flow)
  mock.deleteAgent.mockResolvedValue(true)
  useCollectionViewStore.getState().reset()
  await changeLanguage('en-US')
  setAppearance({ ...DEFAULT_APPEARANCE, mode: 'light' })
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})
afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
  nativeDialog.restore()
  useAuthStore.setState({ user: originalUser })
})
it('shows real totals without page-derived KPI cards and retries a true load failure', async () => {
  mock.list.mockReturnValue({
    agents: [],
    total: 0,
    isLoading: false,
    isError: true,
    refetch: mock.refetch,
  })
  await render()
  expect(container.textContent).toContain('Failed to load Agent list')
  expect(container.textContent).not.toContain(
    'Let agents handle multi-step work',
  )
  await click(button('Retry'))
  expect(mock.refetch).toHaveBeenCalledOnce()
})
it('retains search and list preferences across theme and locale updates without unmounting the search input', async () => {
  const router = await render('/agents?time=detailed')
  expect(container.textContent).toContain('Projects: 7')
  expect(container.textContent).not.toContain('Extended nodes')
  const search =
    container.querySelector<HTMLInputElement>('input[type=search]')!
  await type(search, 'Research')
  expect(mock.list).toHaveBeenLastCalledWith(
    expect.objectContaining({ keywords: '' }),
  )
  await typingPause()
  expect(router.state.location.search).toBe('?q=Research&time=detailed')
  await click(
    container.querySelector<HTMLButtonElement>(
      'button[aria-label="List view"]',
    )!,
  )
  await act(async () => setAppearance({ preset: 'iris', mode: 'dark' }))
  await act(async () => changeLanguage('zh-CN'))
  expect(container.querySelector('input[type=search]')).toBe(search)
  expect(search.value).toBe('Research')
  expect(container.querySelector('time')?.textContent).toBe(
    new Intl.DateTimeFormat('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).format(flow.update_time),
  )
  expect(
    container
      .querySelector('button[aria-label="列表视图"]')
      ?.getAttribute('aria-checked'),
  ).toBe('true')
  expect(container.querySelector('[data-slot="resource-row"]')).not.toBeNull()
  expect(useCollectionViewStore.getState().chosen.agents).toBe('list')
  expect(mock.list).toHaveBeenLastCalledWith(
    expect.objectContaining({ keywords: 'Research' }),
  )
})
it('keeps a failed create draft and its type while theme and locale change, with one inline error owner', async () => {
  mock.setAgent.mockRejectedValue(new Error('private-model-secret'))
  await render()
  const trigger = button('New agent')
  expect(trigger.parentElement?.closest('button')).toBeNull()
  expect(trigger.querySelector('button')).toBeNull()
  await click(trigger)
  expect(document.querySelectorAll('input[id$="-name"]')).toHaveLength(1)
  const name = document.querySelector<HTMLInputElement>('input[id$="-name"]')!
  await click(button('Create and open'))
  expect(mock.setAgent).not.toHaveBeenCalled()
  expect(document.body.textContent).toContain('Enter a name.')
  expect(document.activeElement).toBe(name)
  await type(name, 'Draft workflow')
  expect(document.body.textContent).not.toContain('Enter a name.')
  const pipeline = document.querySelector<HTMLInputElement>(
    'input[type=radio][value=pipeline]',
  )!
  await click(pipeline)
  await click(button('Create and open'))
  await settle()
  expect(mock.setAgent.mock.lastCall?.[0]).toMatchObject({
    title: 'Draft workflow',
    canvas_type: 'pipeline',
    canvas_category: 'dataflow_canvas',
  })
  expect(document.body.textContent).toContain('what you filled in is kept')
  expect(pipeline.checked).toBe(true)
  expect(document.body.textContent).not.toContain('private-model-secret')
  expect(name.value).toBe('Draft workflow')
  expect(mock.setOptions).toHaveBeenCalledWith({
    showToast: false,
    errorFeedback: 'local',
  })
  expect(toast.success).not.toHaveBeenCalled()
  await act(async () => setAppearance({ preset: 'celadon' }))
  await act(async () => changeLanguage('zh-CN'))
  expect(document.querySelector('input[id$="-name"]')).toBe(name)
  expect(name.value).toBe('Draft workflow')
})
it('says at the name field that another agent has the name already', async () => {
  mock.setAgent.mockRejectedValue(
    new APIError(200, 'ERR_102', 'Draft workflow already exists.'),
  )
  await render()
  await click(button('New agent'))
  const name = document.querySelector<HTMLInputElement>('input[id$="-name"]')!
  await type(name, 'Draft workflow')
  await act(async () =>
    name.form!.dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true }),
    ),
  )
  await settle()
  expect(name.getAttribute('aria-invalid')).toBe('true')
  expect(document.body.textContent).toContain('This name is already in use.')
  expect(document.querySelector('[data-slot="create-error"]')).toBeNull()
  expect(document.activeElement).toBe(name)
})
it('rejects unrecognized JSON without creating a blank asset, and accepts a valid empty graph', async () => {
  const router = await render()
  await click(button('Import'))
  await settle()
  const input = document.querySelector<HTMLInputElement>('input[type=file]')!
  async function choose(content: string) {
    const file = new File([content], 'workflow.json', {
      type: 'application/json',
    })
    const read = vi.fn(async () => content)
    Object.defineProperty(file, 'text', { value: read })
    Object.defineProperty(input, 'files', { configurable: true, value: [file] })
    await act(async () =>
      input.dispatchEvent(new Event('change', { bubbles: true })),
    )
    return read
  }
  const name = document.querySelector<HTMLInputElement>('#import-agent-name')!
  await click(button('Import and open'))
  expect(document.body.textContent).toContain('Choose a file first.')
  await choose('{}')
  await settle()
  // Said right after the choice, before anything is sent.
  expect(document.body.textContent).toContain('was not exported from an agent')
  await click(button('Import and open'))
  await settle()
  expect(mock.setAgent).not.toHaveBeenCalled()
  await choose(JSON.stringify({ graph: { nodes: [] } }))
  await settle()
  await click(button('Import and open'))
  await settle()
  expect(mock.setAgent).not.toHaveBeenCalled()
  const read = await choose(JSON.stringify({ graph: { nodes: [], edges: [] } }))
  await settle()
  expect(name.value).toBe('workflow')
  await click(button('Import and open'))
  await settle()
  expect(mock.setAgent).toHaveBeenCalledOnce()
  expect(read).toHaveBeenCalledOnce()
  expect(mock.setAgent.mock.calls[0][0].dsl.components).toEqual({})
  expect(mock.setAgent.mock.calls[0][0].dsl.graph).toEqual({
    nodes: [],
    edges: [],
  })
  expect(router.state.location.pathname).not.toBe('/agents')
  expect(toast.success).toHaveBeenCalledExactlyOnceWith(
    'Imported. Opening the editor',
  )
  expect(mock.setAgent.mock.calls[0][0].title).toBe('workflow')
})
it.each([
  ['user-one', true],
  ['team-reader', false],
  [null, false],
] as const)(
  'limits shared agent changes to its owner (%s)',
  async (id, mayEdit) => {
    const before = useAuthStore.getState().user
    useAuthStore.setState({
      user: id ? { ...owner, id, tenant_id: id } : null,
    })
    try {
      mock.list.mockReturnValue({
        agents: [{ ...flow, permission: 'team' }],
        total: 1,
        isLoading: false,
        isError: false,
        refetch: mock.refetch,
      })
      await render()
      const trigger = container.querySelector<HTMLButtonElement>(
        'button[aria-label="Actions for Research"]',
      )!
      await act(async () =>
        trigger.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }),
        ),
      )
      await settle()
      const actions = [...document.querySelectorAll('[role=menuitem]')].map(
        (element) => element.textContent,
      )
      expect(actions).toContain('Open editor')
      expect(actions.includes('Rename')).toBe(mayEdit)
      expect(actions.includes('Delete')).toBe(mayEdit)
    } finally {
      await act(async () => useAuthStore.setState({ user: before }))
    }
  },
)

it('keeps the selected asset in the delete dialog when the existing delete mutation fails', async () => {
  mock.deleteAgent.mockRejectedValueOnce(new Error('private-delete-trace'))
  await render()
  const trigger = container.querySelector<HTMLButtonElement>(
    'button[aria-label="Actions for Research"]',
  )!
  await act(async () =>
    trigger.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }),
    ),
  )
  await settle()
  const item = [
    ...document.querySelectorAll<HTMLElement>('[role=menuitem]'),
  ].find((element) => element.textContent === 'Delete')!
  await click(item)
  await click(
    button('Confirm delete', document.querySelector('[role=alertdialog]')!),
  )
  await settle()
  expect(mock.deleteAgent).toHaveBeenCalledExactlyOnceWith('flow-one')
  expect(document.querySelector('[role=alertdialog]')).not.toBeNull()
  expect(document.body.textContent).not.toContain('private-delete-trace')
})

it('shows a small collection as kind-badged cards ending in a create card, and pages with the shared pager', async () => {
  mock.list.mockImplementation(() => ({
    agents: [{ ...flow, tags: 'ops,research', release: true }],
    total: 7,
    isLoading: false,
    isError: false,
    refetch: mock.refetch,
  }))
  await render()
  const card = container.querySelector('[data-slot="resource-card"]')!
  expect(card.textContent).toContain('Research')
  expect(card.textContent).toContain('Research workflow')
  expect(card.textContent).toContain('Agent')
  expect(card.textContent).toContain('Published')
  expect(
    [...card.querySelectorAll('[data-slot="resource-chip"]')].map(
      (chip) => chip.textContent,
    ),
  ).toEqual(['ops', 'research'])
  expect(
    card.querySelector('[data-slot="entity-avatar-badge-anchor"]'),
  ).not.toBeNull()
  expect(
    container.querySelector('[data-slot="page-title-bar"] h1')?.textContent,
  ).toBe('Agent Center')
  expect(container.textContent).toContain('1–7 / 7')
  expect(container.querySelector('[data-slot="inline-stats"]')).toBeNull()
  await click(
    container.querySelector<HTMLButtonElement>(
      '[data-slot="resource-create-card"] button',
    )!,
  )
  expect(document.querySelector('input[id$="-name"]')).not.toBeNull()
})
it('lists larger collections as rows with type meta unless cards were chosen', async () => {
  mock.list.mockImplementation(() => ({
    agents: [flow],
    total: 40,
    isLoading: false,
    isError: false,
    refetch: mock.refetch,
  }))
  await render()
  const row = container.querySelector('[data-slot="resource-row"]')!
  expect(row.textContent).toContain('Research')
  expect(row.textContent).toContain('Agent')
  expect(container.querySelector('[data-slot="resource-card"]')).toBeNull()
  await act(async () => root.unmount())
  root = createRoot(container)
  useCollectionViewStore.getState().choose('agents', 'grid')
  await render()
  expect(container.querySelector('[data-slot="resource-card"]')).not.toBeNull()
})
it('gives the empty state the create, template and import paths without duplicating them in the header', async () => {
  mock.list.mockReturnValue({
    agents: [],
    total: 0,
    isLoading: false,
    isError: false,
    refetch: mock.refetch,
  })
  const router = await render()
  const header = container.querySelector('[data-slot="page-title-bar"]')!
  expect(header.textContent).not.toContain('New agent')
  expect(header.textContent).not.toContain('Import')
  expect(header.textContent).toContain('Run logs')
  expect(container.textContent).toContain('Let agents handle multi-step work')
  const paths = [
    ...container.querySelectorAll<HTMLButtonElement>(
      '[data-slot="empty-start"] button',
    ),
  ]
  const path = (title: string) =>
    paths.find((element) => element.textContent?.startsWith(title))!
  expect(paths).toHaveLength(3)
  expect(container.querySelector('input[type=search]')).toBeNull()
  expect(path('New agent')).toBeTruthy()
  expect(path('Import')).toBeTruthy()
  await click(path('Create from template'))
  expect(router.state.location.pathname).toBe('/agent-templates')
})

it('keeps selected owners through language changes and recovers from an empty match', async () => {
  mock.list.mockReturnValue({
    agents: [{ ...flow, tenant_id: 'self' }],
    total: 1,
    isLoading: false,
    isError: false,
    refetch: mock.refetch,
  })
  await render()
  await click(button('Owner'))
  expect(document.body.textContent).not.toContain('Invitation')
  const luna = [
    ...document.querySelectorAll<HTMLElement>('[role=menuitemcheckbox]'),
  ].find((el) => el.textContent === 'Luna')
  await click(luna!)
  expect(mock.list.mock.lastCall?.[0].owner_ids).toEqual(['luna'])
  expect(container.textContent).toContain('No matching projects')
  await act(async () => {
    await changeLanguage('ko-KR')
  })
  expect(container.textContent).toContain('소유자Luna')
  expect(container.textContent).toContain('일치하는 프로젝트가 없습니다')
  await click(button('검색 및 필터 초기화'))
  expect(mock.list.mock.lastCall?.[0].owner_ids).toBeUndefined()
  expect(container.textContent).toContain('Research')
})

it('relabels creation, update and missing times without discarding the release draft', async () => {
  const { QueryClient, QueryClientProvider } =
    await import('@tanstack/react-query')
  const { VersionDialog } = await import('@/pages/agent/version-dialog')
  const client = new QueryClient()
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <VersionDialog
          canvasId="workflow"
          title="Pipeline 版本"
          versions={[
            { id: 'v1', name: 'A', createdAt: 1764000000000 },
            {
              id: 'v2',
              name: 'B',
              createdAt: '',
              updatedAt: '2025-02-01T00:00:00Z',
            },
            { id: 'v3', name: 'C', createdAt: 'unknown' },
          ]}
          onPublish={vi.fn()}
          onOpenExplore={vi.fn()}
          onOpenWebhook={vi.fn()}
        />
      </QueryClientProvider>,
    ),
  )
  const draft = document.querySelector('textarea')!
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      'value',
    )!.set!.call(draft, '发布 초안')
    draft.dispatchEvent(new Event('input', { bubbles: true }))
  })
  for (const [locale, created, updated, missing] of [
    ['en-US', 'Created:', 'Updated:', 'No time info'],
    ['zh-CN', '创建时间：', '更新时间：', '无时间信息'],
    ['ko-KR', '생성 시간:', '수정 시간:', '시간 정보 없음'],
  ] as const) {
    await act(async () => {
      await changeLanguage(locale)
    })
    expect(document.body.textContent).toContain(created)
    expect(document.body.textContent).toContain(updated)
    expect(document.body.textContent).toContain(missing)
    expect(document.querySelector('textarea')?.value).toBe('发布 초안')
  }
})

it('opens links written with the parameters of the service, also for a type that has no name here', async () => {
  const router = await render(
    '/agents?canvas_type=acme_hr_flow&canvas_category=agent_canvas&tags=hr,ops&keywords=cv&page_size=24',
  )
  expect(mock.list).toHaveBeenLastCalledWith({
    page: 1,
    page_size: 24,
    orderby: 'update_time',
    desc: true,
    keywords: 'cv',
    canvas_type: 'acme_hr_flow',
    canvas_category: 'agent_canvas',
    owner_ids: undefined,
    tags: ['hr', 'ops'],
  })
  // Closing, the line keeps its chips until it is gone, out of reach.
  const chips = () => [
    ...container.querySelectorAll<HTMLButtonElement>(
      '.filter-values:not([inert]) [data-slot="filter-value"]',
    ),
  ]
  expect(chips().map((chip) => chip.textContent)).toEqual([
    'TypeAgent',
    'Typeacme_hr_flow',
    'Tagshr',
    'Tagsops',
  ])
  await click(chips()[1])
  expect(router.state.location.search).toBe(
    '?q=cv&type=agent&tag=hr&tag=ops&size=24',
  )
  // The next chip takes the focus, so that one press after the other works.
  expect(document.activeElement).toBe(chips()[1])
  await click(button('Clear filters'))
  expect(router.state.location.search).toBe('?q=cv&size=24')
  expect(chips()).toHaveLength(0)
})

it('tells published from draft, whose agent it is and when it was last edited, as the list sends it', async () => {
  const listed = {
    ...flow,
    // What the list answers with: no canvas, no `release`, no `user_id`.
    dsl: undefined,
    user_id: undefined,
    tenant_id: 'luna',
    nickname: 'Luna',
    canvas_type: 'Customer Support',
    update_time: Date.now() - 2 * 60 * 60 * 1000,
  } as unknown as AgentFlow
  mock.list.mockReturnValue({
    agents: [
      { ...listed, id: 'a', release_time: 1000 },
      { ...listed, id: 'b', release_time: null },
    ],
    total: 2,
    isLoading: false,
    isError: false,
    refetch: mock.refetch,
  })
  await render()
  const [live, draft] = container.querySelectorAll(
    '[data-slot="resource-card"]',
  )
  expect(live.textContent).toContain('Agent · Customer support')
  expect(live.textContent).toContain('Published')
  // The name is the owner's: nobody is said to have made the last change.
  expect(live.textContent).toMatch(/Owner.*Luna·Last edited2 hours ago/)
  expect(live.textContent).not.toContain('Nodes')
  expect(draft.textContent).toContain('Draft')
})

it.each([true, false])(
  'does not flash zero results while the list loads on entry or return (cold %s)',
  async (cold) => {
    mock.list.mockReturnValue({
      agents: [],
      total: 0,
      isLoading: cold,
      isFetching: true,
      isError: false,
      refetch: mock.refetch,
    })
    await render()
    expect(container.querySelector('[data-slot="empty-start"]')).toBeNull()
    expect(container.textContent).toContain('Loading agents')
  },
)
it('keeps a cached list visible while refetching on return', async () => {
  mock.list.mockReturnValue({
    agents: [flow],
    total: 1,
    isLoading: false,
    isFetching: true,
    isError: false,
    refetch: mock.refetch,
  })
  await render()
  expect(container.textContent).toContain('Research')
  expect(container.querySelector('[data-slot="empty-start"]')).toBeNull()
  expect(container.textContent).not.toContain('Loading agents')
})

it.each([0, 1, 2])(
  'opens a group at mixed position %i without asking for a canvas',
  async (position) => {
    const catalog: unknown[] = [
      flow,
      { ...flow, id: 'pipeline', canvas_category: 'dataflow_canvas' },
    ]
    catalog.splice(position, 0, {
      id: 'group-a',
      title: 'Reading rules',
      description: 'Document structure',
      type: 'compilation_template_group',
      template_count: 2,
      scope: 'file',
    })
    mock.list.mockReturnValue({
      catalog,
      agents: [flow],
      total: position ? 22 : 3,
    })
    const router = await render('/agents?sort=name&q=rules')
    expect(container.textContent).toContain('Template group')
    await click(button('Reading rules'))
    expect(router.state.location.pathname).toBe('/agents/compilation/group-a')
    expect(router.state.location.search).toBe('?sort=name&q=rules')
    expect(mock.setAgent).not.toHaveBeenCalled()
    expect(mock.deleteAgent).not.toHaveBeenCalled()
  },
)

it('carries the draft name into the template editor without creating an agent', async () => {
  const router = await render('/agents?sort=name')
  await click(button('New agent'))
  await click(
    document.querySelector<HTMLInputElement>(
      'input[type=radio][value=compilation]',
    )!,
  )
  await type(
    document.querySelector<HTMLInputElement>('#new-agent-name')!,
    '  My rules  ',
  )
  await click(button('Configure templates'))
  expect(router.state.location.pathname).toBe('/agents/compilation')
  expect(router.state.location.state).toMatchObject({ name: 'My rules' })
  expect(router.state.location.search).toBe('?sort=name')
  expect(mock.setAgent).not.toHaveBeenCalled()
})

it.each([
  ['agent', 0, 1],
  ['compilation_template_group', 25, 2],
  ['compilation_template_group', 0, 1],
] as const)(
  'replaces an empty %s page after deletion with %i remaining items',
  async (type, total, expected) => {
    mock.list.mockReturnValue({
      agents: [],
      total,
      isLoading: false,
      isFetching: false,
      isError: false,
    })
    const router = await render(
      '/agents?type=' + type + '&q=cv&tag=ops&size=24&page=9&from=team',
    )
    const params = new URLSearchParams(router.state.location.search)
    expect(router.state.historyAction).toBe('REPLACE')
    expect(params.get('from')).toBe('team')
    expect(params.get('tag')).toBe('ops')
    expect(params.get('q')).toBe('cv')
    expect(params.get('type')).toBe(type)
    expect(Number(params.get('page') ?? 1)).toBe(expected)
    expect(mock.list).toHaveBeenLastCalledWith(
      expect.objectContaining({ page: expected, page_size: 24 }),
    )
  },
)

it.each(['isFetching', 'isLoading', 'isError'])(
  'keeps the desired agent page during %s',
  async (flag) => {
    mock.list.mockReturnValue({
      agents: [],
      total: 0,
      [flag]: true,
      refetch: mock.refetch,
    })
    const router = await render('/agents?page=2')
    expect(router.state.location.search).toBe('?page=2')
  },
)

it('changes the page size from page two and restores the filtered URL on back', async () => {
  mock.list.mockReturnValue({
    agents: [flow],
    total: 72,
    isLoading: false,
    isFetching: false,
    isError: false,
  })
  const router = await render('/agents?q=cv&tag=ops&size=12&page=2&from=team')
  expect(mock.list).toHaveBeenLastCalledWith(
    expect.objectContaining({ page: 2, page_size: 12 }),
  )
  const change = button('12 / page')
  await act(async () =>
    change.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }),
    ),
  )
  await settle()
  const choice = [
    ...document.querySelectorAll<HTMLElement>('[role="menuitemradio"]'),
  ].find((el) => el.textContent?.includes('48 / page'))!
  await click(choice)
  await settle()
  const search = new URLSearchParams(router.state.location.search)
  expect(search.get('page') ?? '1').toBe('1')
  expect(search.get('size')).toBe('48')
  expect(search.get('q')).toBe('cv')
  expect(search.get('tag')).toBe('ops')
  expect(search.get('from')).toBe('team')
  expect(mock.list).toHaveBeenLastCalledWith(
    expect.objectContaining({ page: 1, page_size: 48 }),
  )
  await act(async () => router.navigate(-1))
  expect(mock.list).toHaveBeenLastCalledWith(
    expect.objectContaining({ page: 2, page_size: 12 }),
  )
  await act(async () => router.navigate(1))
  expect(mock.list).toHaveBeenLastCalledWith(
    expect.objectContaining({ page: 1, page_size: 48 }),
  )
})
