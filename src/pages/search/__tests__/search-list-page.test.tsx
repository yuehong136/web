import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { changeLanguage } from '@/locales/i18n'
import { useCollectionViewStore } from '@/stores/collection-view'
import type { SearchAppListItem } from '@/types/search'
import { SearchListPage } from '../SearchListPage'

const mock = vi.hoisted(() => ({
  list: vi.fn(),
  remove: vi.fn(),
  forget: vi.fn(),
}))
vi.mock('../detail/hooks/search-session', () => ({
  forgetSearchApp: mock.forget,
}))
vi.mock('@/hooks/use-team-request', () => ({
  useFetchJoinedTeams: () => ({
    joinedTeams: [
      { tenant_id: 'blue', nickname: 'Blue team', role: 'normal' },
      { tenant_id: 'red', nickname: 'Red team', role: 'normal' },
      { tenant_id: 'pending', nickname: 'Invitation', role: 'invite' },
    ],
  }),
}))
vi.mock('@/hooks/use-search-request', () => ({
  useFetchSearchAppList: (params: unknown) => mock.list(params),
  useDeleteSearch: () => ({ deleteSearch: mock.remove }),
}))
vi.mock('../components/CreateSearchDialog', () => ({
  default: ({ open }: { open: boolean }) =>
    open ? <p>create-search</p> : null,
}))

const apps: SearchAppListItem[] = [
  {
    id: 'a',
    name: 'Handbook search',
    tenant_id: 'docs',
    nickname: 'Library team',
    tenant_avatar: '/team.png',
    description: 'Policies',
    kb_ids: ['kb-1', 'kb-2'],
    summary: true,
    related_search: false,
    create_time: 1000,
    update_time: 2000,
  },
  {
    id: 'b',
    name: 'Unlinked search',
    tenant_id: 'archive',
    nickname: '  ',
    kb_ids: [],
    summary: false,
    related_search: true,
    create_time: 1000,
    update_time: 1000,
  },
]
let root: Root
let container: HTMLDivElement
const list = (searchApps: SearchAppListItem[], total: number) =>
  mock.list.mockReturnValue({
    searchApps,
    total,
    isLoading: false,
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
      { path: '/search', element: <SearchListPage /> },
      { path: '/search/:id', element: <h1>Search detail</h1> },
    ],
    { initialEntries: ['/search'] },
  )
  await act(async () => root.render(<RouterProvider router={router} />))
  return router
}

beforeEach(async () => {
  Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true)
  vi.clearAllMocks()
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

it('lists search apps as rows with knowledge status, page-scoped feature counts and the shared pager', async () => {
  list(apps, 30)
  const router = await render()
  const rows = container.querySelectorAll('[data-slot="resource-row"]')
  expect(rows).toHaveLength(2)
  expect(rows[0].textContent).toContain('Library team')
  expect(rows[1].textContent).toContain('archive')
  expect(rows[0].textContent).toContain('2 knowledge bases')
  expect(rows[1].textContent).toContain('No knowledge base')
  expect(
    container.querySelector('[data-slot="page-title-bar"]')?.textContent,
  ).toContain('Search apps: 30')
  expect(container.textContent).toContain(
    'This page: AI summary on 1 · related questions on 1',
  )
  expect(container.textContent).toContain('1–12 / 30')
  expect(container.querySelector('[data-slot="inline-stats"]')).toBeNull()
  expect(mock.list).toHaveBeenLastCalledWith(
    expect.objectContaining({ page: 1, page_size: 12 }),
  )
  await act(async () => button('Handbook search')!.click())
  expect(router.state.location.pathname).toBe('/search/a')
})

it('opens a small collection as search-badged cards and remembers a switch to rows', async () => {
  list(apps, 2)
  await render()
  const cards = container.querySelectorAll('[data-slot="resource-card"]')
  expect(cards).toHaveLength(2)
  expect(cards[0].textContent).toContain('Library team')
  expect(cards[1].textContent).toContain('archive')
  expect(cards[0].textContent).toContain('2 knowledge bases')
  expect(cards[1].textContent).toContain('No knowledge base')
  expect(
    cards[0].querySelector('[data-slot="entity-avatar-badge-anchor"]'),
  ).not.toBeNull()
  expect(
    container.querySelector('[data-slot="resource-create-card"]'),
  ).not.toBeNull()
  await act(async () =>
    container
      .querySelector<HTMLButtonElement>('button[aria-label="List view"]')!
      .click(),
  )
  expect(container.querySelectorAll('[data-slot="resource-row"]')).toHaveLength(
    2,
  )
  expect(useCollectionViewStore.getState().chosen.search).toBe('list')
})

it('keeps the create action in the empty state only', async () => {
  list([], 0)
  await render()
  const header = container.querySelector('[data-slot="page-title-bar"]')!
  expect(button('Create search app', header)).toBeUndefined()
  expect(container.textContent).toContain('Search your documents in one place')
  const create = [
    ...container.querySelectorAll<HTMLButtonElement>(
      '[data-slot="empty-start"] button',
    ),
  ].find((element) => element.textContent?.startsWith('Create search app'))!
  await act(async () => create.click())
  expect(document.body.textContent).toContain('create-search')
})

it('ends what was kept for an app only once it is deleted', async () => {
  // A session of rounds nobody can open again would still hold the tab open.
  list(apps, 2)
  await render()
  const remove = async () => {
    await act(async () =>
      container
        .querySelector<HTMLButtonElement>(
          '[data-slot="resource-card"] button[aria-haspopup="menu"]',
        )!
        .click(),
    )
    await act(async () =>
      [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')]
        .find((item) => item.textContent?.includes('Delete'))!
        .click(),
    )
    await act(async () =>
      button(
        'Delete',
        document.querySelector('[role="alertdialog"]')!,
      )!.click(),
    )
  }
  mock.remove.mockRejectedValueOnce(new Error('No'))
  await remove()
  expect(mock.remove).toHaveBeenCalledWith('a')
  expect(mock.forget).not.toHaveBeenCalled()
  mock.remove.mockResolvedValueOnce(undefined)
  await remove()
  expect(mock.forget).toHaveBeenCalledExactlyOnceWith('a')
})

it('retains the owner scope during a page load and clears it from an empty match', async () => {
  list(apps, 30)
  await render()
  const openFilter = (key: string) =>
    act(async () =>
      container
        .querySelector<HTMLButtonElement>(`[data-filter-key="${key}"]`)!
        .click(),
    )
  const choose = (name: string) =>
    act(async () =>
      [...document.querySelectorAll<HTMLElement>('[role="menuitemcheckbox"]')]
        .find((el) => el.textContent?.trim() === name)!
        .click(),
    )
  await openFilter('owner')
  expect(document.body.textContent).not.toContain('Invitation')
  await choose('Blue team')
  expect(mock.list.mock.lastCall?.[0]).toMatchObject({
    owner_ids: ['blue'],
    page: 1,
    page_size: 12,
  })
  mock.list.mockReturnValueOnce({
    searchApps: [],
    total: 0,
    isLoading: true,
    isError: false,
  })
  await act(async () =>
    container
      .querySelector<HTMLButtonElement>('button[aria-label="Next"]')!
      .click(),
  )
  expect(mock.list.mock.lastCall?.[0]).toMatchObject({
    page: 2,
    owner_ids: ['blue'],
  })
  list([], 0)
  await choose('Red team')
  expect(mock.list.mock.lastCall?.[0].page).toBe(1)
  expect(mock.list.mock.lastCall?.[0].owner_ids).toEqual(['blue', 'red'])
  await act(async () =>
    document.activeElement?.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    ),
  )
  list(apps, 30)
  await act(async () => button('Clear search and filters')!.click())
  expect(mock.list.mock.lastCall?.[0].owner_ids).toBeUndefined()
  expect(container.textContent).toContain('Handbook search')
})

it.each([0, 12])(
  'returns to the first search page when only %i apps remain',
  async (total) => {
    list(apps, 13)
    await render()
    list([], total)
    await act(async () => {
      container
        .querySelector<HTMLButtonElement>('button[aria-label="Next"]')!
        .click()
    })
    expect(mock.list.mock.calls.some(([params]) => params.page === 2)).toBe(
      true,
    )
    expect(mock.list.mock.lastCall?.[0]).toMatchObject({
      page: 1,
      page_size: 12,
    })
  },
)

it('keeps the summary filter while the last locally paged match disappears', async () => {
  const matches = Array.from({ length: 13 }, (_, i) => ({
    ...apps[0],
    id: String(i),
    name: 'Handbook ' + i,
  }))
  list([...matches, apps[1]], 14)
  await render()
  await act(async () =>
    container
      .querySelector<HTMLButtonElement>('[data-filter-key="summary"]')!
      .click(),
  )
  await act(async () =>
    [...document.querySelectorAll<HTMLElement>('[role="menuitemcheckbox"]')]
      .find((el) => el.textContent?.trim() === 'Enabled')!
      .click(),
  )
  expect(container.textContent).toContain('1–12 / 13')
  list([...matches.slice(0, 12), apps[1]], 13)
  await act(async () =>
    container
      .querySelector<HTMLButtonElement>('button[aria-label="Next"]')!
      .click(),
  )
  expect(container.textContent).toContain('1–12 / 12')
  const active = [
    ...container.querySelectorAll('[data-slot="resource-row"]:not([inert])'),
  ]
  expect(active).toHaveLength(12)
  expect(
    active.some((row) => row.textContent?.includes('Unlinked search')),
  ).toBe(false)
  expect(mock.list.mock.lastCall?.[0].page).toBe(1)
  expect(mock.list.mock.lastCall?.[0].page_size).toBeGreaterThan(12)
})
