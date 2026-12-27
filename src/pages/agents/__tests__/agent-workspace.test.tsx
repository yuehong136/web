import * as React from 'react'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import AgentsPage from '../index'
import { changeLanguage } from '@/locales/i18n'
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
const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20))
  })
const type = (input: HTMLInputElement, value: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
async function render() {
  const router = createMemoryRouter(
    [
      { path: '/agents', element: <AgentsPage /> },
      { path: '*', element: <h1>Editor</h1> },
    ],
    { initialEntries: ['/agents'] },
  )
  await act(async () => root.render(<RouterProvider router={router} />))
  await settle()
  return router
}
beforeEach(async () => {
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
  await render()
  expect(container.textContent).toContain('Projects: 7')
  expect(container.textContent).not.toContain('Extended nodes')
  const search =
    container.querySelector<HTMLInputElement>('input[type=search]')!
  await type(search, 'Research')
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
  const trigger = button('New asset')
  expect(trigger.parentElement?.closest('button')).toBeNull()
  expect(trigger.querySelector('button')).toBeNull()
  await click(trigger)
  expect(document.querySelectorAll('input[id$="-name"]')).toHaveLength(1)
  const name = document.querySelector<HTMLInputElement>('input[id$="-name"]')!
  await type(name, 'Draft workflow')
  await click(button('Continue'))
  await settle()
  expect(document.body.textContent).toContain('Your name and type are kept')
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
it('rejects unrecognized JSON without creating a blank asset, and accepts a valid empty graph', async () => {
  const router = await render()
  await click(button('Import JSON'))
  const input = document.querySelector<HTMLInputElement>('input[type=file]')!
  async function choose(content: string) {
    const file = new File([content], 'workflow.json', {
      type: 'application/json',
    })
    Object.defineProperty(file, 'text', { value: async () => content })
    Object.defineProperty(input, 'files', { configurable: true, value: [file] })
    await act(async () =>
      input.dispatchEvent(new Event('change', { bubbles: true })),
    )
  }
  await choose('{}')
  await click(button('Import workflow'))
  await settle()
  expect(mock.setAgent).not.toHaveBeenCalled()
  expect(document.body.textContent).toContain('Could not import this workflow')
  await choose(JSON.stringify({ graph: { nodes: [], edges: [] } }))
  await click(button('Import workflow'))
  await settle()
  expect(mock.setAgent).toHaveBeenCalledOnce()
  expect(mock.setAgent.mock.calls[0][0].dsl.graph).toEqual({
    nodes: [],
    edges: [],
  })
  expect(router.state.location.pathname).not.toBe('/agents')
  expect(toast.success).toHaveBeenCalledExactlyOnceWith('Workflow imported')
})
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
  expect(header.textContent).not.toContain('New asset')
  expect(header.textContent).not.toContain('Import JSON')
  expect(header.textContent).toContain('Ops logs')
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
  expect(path('New asset')).toBeTruthy()
  expect(path('Import JSON')).toBeTruthy()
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
          tokenReady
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

it('matches an exact canvas type independently of the agent and pipeline category', async () => {
  await render()
  const field = container.querySelector<HTMLInputElement>(
    'input[aria-label="Exact canvas type"]',
  )!
  await type(field, '  Support  ')
  expect(mock.list).toHaveBeenLastCalledWith(
    expect.objectContaining({
      page: 1,
      canvas_type: 'Support',
      canvas_category: undefined,
    }),
  )
  await type(field, '')
  expect(mock.list).toHaveBeenLastCalledWith(
    expect.objectContaining({ canvas_type: undefined }),
  )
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
    expect(
      container.querySelector('[data-slot="collection-skeleton"]'),
    ).not.toBeNull()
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
  expect(
    container.querySelector('[data-slot="collection-skeleton"]'),
  ).toBeNull()
})
