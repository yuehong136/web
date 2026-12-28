import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { changeLanguage } from '@/locales/i18n'
import { useMemoryStore } from '@/stores/memory'
import { useCollectionViewStore } from '@/stores/collection-view'
import type { Memory } from '@/types/memory'
import { MemoryListPage } from '../MemoryListPage'

const mock = vi.hoisted(() => ({ list: vi.fn() }))
vi.mock('@/hooks/use-team-request', () => ({
  useFetchJoinedTeams: () => ({
    joinedTeams: [
      { tenant_id: 'luna', nickname: 'Luna', role: 'normal' },
      { tenant_id: 'pending', nickname: 'Invitation', role: 'invite' },
    ],
  }),
}))
vi.mock('@/hooks/use-memory', () => ({
  useMemoryList: (params: unknown) => mock.list(params),
  useCreateMemory: () => ({ mutate: vi.fn(), isPending: false }),
  useUpdateMemory: () => ({ mutate: vi.fn(), isPending: false }),
  useDeleteMemory: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useDebouncedSearch: (value: string) => value,
}))
vi.mock('@/components/memory', () => ({
  CreateMemoryDialog: ({ open }: { open: boolean }) =>
    open ? <p>create-memory</p> : null,
}))

const memories = [
  {
    id: 'm1',
    name: 'Support memory',
    llm_id: 'Support Chat@Example',
    embd_id: 'Support Embedding@Example',
    description: 'Customer facts',
    memory_type: ['raw', 'semantic'],
    storage_type: 'table',
    permissions: 'team',
    create_time: 1_700_000_000_000,
  },
] as unknown as Memory[]
let root: Root
let container: HTMLDivElement
const list = (memoryList: Memory[], total: number) =>
  mock.list.mockReturnValue({
    data: { memory_list: memoryList, total_count: total },
    isPending: false,
    isError: false,
    refetch: vi.fn(),
  })
const button = (text: string, scope: ParentNode = container) =>
  [...scope.querySelectorAll<HTMLButtonElement>('button')].find(
    (element) => element.textContent === text,
  )

async function render() {
  const router = createMemoryRouter(
    [
      { path: '/memory', element: <MemoryListPage /> },
      { path: '/memory/:id', element: <h1>Memory detail</h1> },
    ],
    { initialEntries: ['/memory'] },
  )
  await act(async () => root.render(<RouterProvider router={router} />))
  return router
}

beforeEach(async () => {
  Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true)
  vi.clearAllMocks()
  useMemoryStore.getState().resetFilter()
  useMemoryStore.setState({ page: 1, pageSize: 12 })
  useCollectionViewStore.getState().reset()
  await changeLanguage('en-US')
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})
afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
})

it('lists memory banks as rows with the server total and opens a bank', async () => {
  list(memories, 25)
  const router = await render()
  const row = container.querySelector('[data-slot="resource-row"]')!
  expect(row.textContent).toContain('Support memory')
  expect(row.textContent).toContain('Team')
  expect(
    row.querySelector('[data-slot="resource-caption"]')?.textContent,
  ).toContain('Support Chat')
  expect(row.textContent).toContain('Support Chat')
  expect(row.textContent).toContain('Support Embedding')
  expect(
    container.querySelector('[data-slot="page-title-bar"]')?.textContent,
  ).toContain('Memory banks: 25')
  expect(container.textContent).toContain('1–12 / 25')
  await act(async () => button('Support memory')!.click())
  expect(router.state.location.pathname).toBe('/memory/m1')
})

it('shows display references without exposing registration IDs on cards', async () => {
  const opaque = '0123456789abcdef0123456789abcdef'
  list(
    [{ ...memories[0], llm_id: 'research@q4@alpha@Example', embd_id: opaque }],
    1,
  )
  await render()
  const card = container.querySelector('[data-slot="resource-card"]')!
  expect(card.textContent).toContain('research@q4')
  expect(card.textContent).toContain('alpha')
  expect(card.textContent).not.toContain(opaque)
})

it('keeps an edited bank in its creation order after refreshing cards', async () => {
  const newest = { ...memories[0], id: 'new', name: 'Newer', create_time: 200 }
  const oldest = { ...memories[0], id: 'old', name: 'Older', create_time: 100 }
  list([newest, oldest], 2)
  await render()
  const labels = () =>
    [...container.querySelectorAll('[data-slot="resource-card"]')].map(
      (card) => card.textContent,
    )
  expect(labels()).toEqual([
    expect.stringContaining('Newer'),
    expect.stringContaining('Older'),
  ])
  list([newest, { ...oldest, name: 'Edited', update_time: 300 }], 2)
  await act(async () => {
    useMemoryStore.setState({ pageSize: 24 })
  })
  expect(labels()).toEqual([
    expect.stringContaining('Newer'),
    expect.stringContaining('Edited'),
  ])
})

it('shows memory types as neutral badges on cards', async () => {
  vi.useFakeTimers({ now: Date.parse('2026-12-26'), toFake: ['Date'] })
  list(memories, 1)
  await render()
  const card = container.querySelector('[data-slot="resource-card"]')!
  expect(card.textContent).toContain('Support Chat')
  expect(card.textContent).toContain('Support Embedding')
  const badges = card.querySelectorAll('[data-slot="badge"]')
  expect([...badges].map((badge) => badge.textContent)).toEqual([
    'Raw',
    'Semantic',
  ])
  expect((badges[0] as HTMLElement).dataset.tone).toBe('neutral')
  // How long ago in the language of the page, the exact time on hover.
  for (const [locale, ago] of [
    ['zh-CN', '3年前'],
    ['ko-KR', '3년 전'],
    ['en-US', '3 years ago'],
  ] as const) {
    await act(async () => {
      await changeLanguage(locale)
    })
    const time = card.querySelector('time')!
    expect(time.textContent).toBe(ago)
    expect(time.title).toContain('2023')
  }
  vi.useRealTimers()
})

it('moves the create action into the empty state', async () => {
  list([], 0)
  await render()
  const header = container.querySelector('[data-slot="page-title-bar"]')!
  expect(button('Create memory bank', header)).toBeUndefined()
  expect(container.textContent).toContain('Give your agents a memory')
  const create = [
    ...container.querySelectorAll<HTMLButtonElement>(
      '[data-slot="empty-start"] button',
    ),
  ].find((element) => element.textContent?.startsWith('Create memory bank'))!
  await act(async () => create.click())
  expect(document.body.textContent).toContain('create-memory')
})

it('sends the selected tenant alongside memory type and storage filters', async () => {
  list(memories, 1)
  useMemoryStore
    .getState()
    .setFilter({ memoryType: ['raw'], storageType: 'table' })
  await render()
  await act(async () => button('Owner')!.click())
  const option = [
    ...document.querySelectorAll<HTMLElement>('[role=menuitemcheckbox]'),
  ].find((el) => el.textContent === 'Luna')
  await act(async () => option!.click())
  expect(mock.list.mock.lastCall?.[0]).toMatchObject({
    page: 1,
    tenant_id: ['luna'],
    memory_type: ['raw'],
    storage_type: 'table',
  })
  await act(async () =>
    (
      container.querySelector<HTMLButtonElement>(
        '[aria-label="Clear filters"]',
      ) ?? button('Clear filters')!
    ).click(),
  )
  expect(mock.list.mock.lastCall?.[0].tenant_id).toBeUndefined()
})

it.each([
  [0, 1],
  [1, 1],
  [24, 2],
])(
  'shows the last available page after deletion (%i left)',
  async (total, expected) => {
    useMemoryStore.getState().setFilter({ keywords: 'Mars' })
    useMemoryStore.getState().setPage(3)
    list([], total)
    await render()
    expect(useMemoryStore.getState().page).toBe(expected)
    expect(mock.list).toHaveBeenLastCalledWith(
      expect.objectContaining({
        page: expected,
        page_size: 12,
        keywords: 'Mars',
      }),
    )
  },
)

it.each(['isPending', 'isFetching', 'isPlaceholderData', 'isError'])(
  'preserves the requested memory page during %s',
  async (flag) => {
    useMemoryStore.getState().setPage(2)
    mock.list.mockReturnValue({
      data: { memory_list: [], total_count: 0 },
      [flag]: true,
      refetch: vi.fn(),
    })
    await render()
    expect(useMemoryStore.getState().page).toBe(2)
  },
)
