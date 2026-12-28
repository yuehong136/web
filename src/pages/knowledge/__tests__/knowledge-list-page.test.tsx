import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { changeLanguage } from '@/locales/i18n'
import type { KnowledgeBase } from '@/types/api'
import { KnowledgeListPage } from '../KnowledgeListPage'
import { useOwnerFilter } from '@/hooks/use-owner-filter'

const mocks = vi.hoisted(() => ({
  list: vi.fn(),
  owners: vi.fn(),
  deleteKnowledge: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
}))
vi.mock('@/hooks/use-team-request', () => ({
  useFetchJoinedTeams: () => ({
    joinedTeams: [
      { tenant_id: 'luna', nickname: 'Luna', role: 'normal' },
      { tenant_id: 'pending', nickname: 'Invitation', role: 'invite' },
    ],
  }),
}))
vi.mock('@/hooks/use-knowledge-request', () => ({
  useFetchKnowledgeList: mocks.list,
  useFetchKnowledgeOwners: mocks.owners,
  useDeleteKnowledge: () => ({ deleteKnowledge: mocks.deleteKnowledge }),
  useUpdateKnowledge: () => ({ updateKnowledge: vi.fn() }),
}))
vi.mock('@/lib/toast', () => ({
  toast: { success: mocks.success, error: mocks.error },
}))

const base = (
  id: string,
  overrides: Partial<KnowledgeBase> = {},
): KnowledgeBase =>
  ({
    id,
    name: id,
    tenant_id: 'tenant',
    permission: 'me',
    doc_num: 0,
    chunk_num: 0,
    token_num: 0,
    parser_id: 'naive',
    embd_id: 'bge-m3',
    update_time: 1_763_000_000_000,
    ...overrides,
  }) as KnowledgeBase

// One page of a 40-base collection.
const page = [
  base('Manuals', { doc_num: 4, chunk_num: 120, permission: 'team' }),
  base('Drafts'),
  base('Contracts', { doc_num: 2, chunk_num: 30 }),
]

let root: Root
let container: HTMLDivElement
const click = (element: Element) =>
  act(async () => (element as HTMLElement).click())
const buttonByText = (text: string, scope: ParentNode = document) =>
  [...scope.querySelectorAll<HTMLButtonElement>('button')].find(
    (button) => button.textContent?.trim() === text,
  )

async function render() {
  const router = createMemoryRouter(
    [
      { path: '/knowledge', element: <KnowledgeListPage /> },
      { path: '/knowledge/create', element: <h1>Create page</h1> },
      { path: '/settings/datasource', element: <h1>Data sources</h1> },
    ],
    { initialEntries: ['/knowledge'] },
  )
  await act(async () => root.render(<RouterProvider router={router} />))
  return router
}

beforeEach(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  vi.clearAllMocks()
  mocks.owners.mockReturnValue({
    data: [
      { id: 'tenant', label: 'Desk', count: 100 },
      { id: 'luna', label: 'Luna', count: 1 },
    ],
    refetch: vi.fn(),
  })
  mocks.list.mockReturnValue({
    knowledgeBases: page,
    total: 40,
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  })
  mocks.deleteKnowledge.mockResolvedValue(undefined)
  await changeLanguage('en-US')
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
})

it('counts the whole collection in the title and labels sums as this page', async () => {
  await render()
  const head = container.querySelector('[data-slot="page-title-bar"]')!
  expect(head.querySelector('h1')?.textContent).toBe('Knowledge bases')
  expect(head.textContent).toContain('40 knowledge bases')

  const stats = container.querySelector('[data-slot="knowledge-page-stats"]')!
  expect(stats.closest('[data-slot="collection-footer"]')).not.toBeNull()
  const figures = [...stats.querySelectorAll('dt')].map((term) => [
    term.textContent,
    term.nextElementSibling?.textContent,
  ])
  expect(figures).toEqual([
    ['Bases on this page', '3'],
    ['Documents on this page', '6'],
    ['Chunks on this page', '150'],
  ])
  // No stat-card row: the page-scoped InlineStats is the only figure strip.
  expect(container.querySelectorAll('dl')).toHaveLength(1)
})

it('groups the page by document status, empty bases first', async () => {
  await render()
  const groups = [
    ...container.querySelectorAll<HTMLElement>('[data-slot="knowledge-group"]'),
  ].map((heading) => heading.textContent)
  expect(groups).toEqual(['Empty1', 'Has documents2'])
  const lists = [...container.querySelectorAll('ul[aria-label]')].map(
    (list) => [
      list.getAttribute('aria-label'),
      [...list.querySelectorAll('[data-slot="resource-name"]')].map(
        (name) => name.textContent,
      ),
    ],
  )
  expect(lists).toEqual([
    ['Empty', ['Drafts']],
    ['Has documents', ['Manuals', 'Contracts']],
  ])
})

it('creates through the full create page, not a dialog', async () => {
  const router = await render()
  await click(buttonByText('Create knowledge base', container)!)
  expect(router.state.location.pathname).toBe('/knowledge/create')
  expect(document.querySelector('[role="dialog"]')).toBeNull()
  expect(container.querySelector('h1')?.textContent).toBe('Create page')
})

it('deletes the selected bases after a confirm dialog', async () => {
  await render()
  const select = container.querySelector<HTMLElement>(
    '[aria-label="Select Drafts"]',
  )!
  await click(select)
  const bar = container.querySelector('[data-slot="bulk-action-bar"]')!
  expect(bar.textContent).toContain('1 selected')
  await click(buttonByText('Delete', bar)!)
  const dialog = document.querySelector('[role="alertdialog"]')!
  expect(dialog.textContent).toContain('Delete the selected knowledge base?')
  expect(mocks.deleteKnowledge).not.toHaveBeenCalled()
  await click(buttonByText('Delete', dialog)!)
  expect(mocks.deleteKnowledge).toHaveBeenCalledExactlyOnceWith('Drafts')
  expect(container.querySelector('[data-slot="bulk-action-bar"]')).toBeNull()
})

it('distinguishes embedding instances without rendering opaque registration IDs', async () => {
  const binding = 'a'.repeat(32)
  mocks.list.mockReturnValue({
    knowledgeBases: [
      base('East', { embd_id: binding, embedding_model: 'bge@east@Ollama' }),
      base('West', {
        embd_id: 'b'.repeat(32),
        embedding_model: 'bge@west@Ollama',
      }),
      base('Shared', { embd_id: binding }),
    ],
    total: 3,
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  })
  const router = await render()
  for (const name of ['east', 'west']) {
    const title = 'bge@' + name + '@Ollama'
    const chip = [
      ...container.querySelectorAll('[data-slot="resource-chip"] [title]'),
    ].find((element) => element.getAttribute('title') === title)
    expect(chip?.textContent).toBe('bge@' + name)
  }
  expect(container.innerHTML).not.toContain(binding)
  router.dispose()
})

it('opens small collections as cards with identity chips and a create card', async () => {
  mocks.list.mockReturnValue({
    knowledgeBases: page,
    total: 3,
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  })
  const router = await render()
  const cards = [
    ...container.querySelectorAll<HTMLElement>('[data-slot="resource-card"]'),
  ]
  expect(cards.map((card) => card.querySelector('h3')?.textContent)).toEqual([
    'Drafts',
    'Manuals',
    'Contracts',
  ])
  const manuals = cards[1]
  const chips = [
    ...manuals.querySelectorAll('[data-slot="resource-chip"]'),
  ].map((chip) => chip.textContent)
  expect(chips).toEqual(['bge-m3', '4 documents', '120 chunks'])
  // Quick actions fold into the card menu; selection still works.
  expect(
    manuals.querySelector('[aria-label="More actions for Manuals"]'),
  ).not.toBeNull()
  expect(manuals.querySelector('[aria-label="Select Manuals"]')).not.toBeNull()

  const create = container.querySelector<HTMLButtonElement>(
    '[data-slot="resource-create-card"] button',
  )!
  await click(create)
  expect(router.state.location.pathname).toBe('/knowledge/create')
})

it('keeps the view the user picked over the small-collection default', async () => {
  mocks.list.mockReturnValue({
    knowledgeBases: page,
    total: 3,
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  })
  await render()
  expect(container.querySelector('[data-slot="resource-card"]')).not.toBeNull()
  const list = container.querySelector<HTMLElement>(
    '[role="radio"][aria-label="List view"]',
  )!
  await click(list)
  expect(container.querySelector('[data-slot="resource-card"]')).toBeNull()
  expect(container.querySelectorAll('[data-slot="resource-row"]')).toHaveLength(
    3,
  )
})

it('starts an empty workspace with real start paths, not a bare message', async () => {
  mocks.list.mockReturnValue({
    knowledgeBases: [],
    total: 0,
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  })
  const router = await render()
  const start = container.querySelector('[data-slot="empty-start"]')!
  expect(start.querySelector('h2')?.textContent).toBe(
    'Build a knowledge base so every answer has a source',
  )
  // No filter bar or header create button over an empty workspace.
  expect(buttonByText('Create knowledge base', container)).toBeUndefined()
  const paths = [...start.querySelectorAll<HTMLButtonElement>('li button')]
  expect(
    paths.map((path) => path.querySelector('span span')?.textContent),
  ).toEqual(['Upload files', 'Connect a data source'])
  await click(paths[1])
  expect(router.state.location.pathname).toBe('/settings/datasource')
})

it('keeps a removed membership available for deselection and excludes invitations', async () => {
  let options: { value: string; label: unknown }[] = []
  function Probe() {
    const filter = useOwnerFilter(['former-team'])
    options = filter.options.map(({ value, label }) => ({ value, label }))
    return null
  }
  await act(async () => root.render(<Probe />))
  expect(options).toContainEqual({ value: 'former-team', label: 'former-team' })
  expect(options).toContainEqual({ value: 'luna', label: 'Luna' })
  expect(options.some(({ value }) => value === 'pending')).toBe(false)
})

it('finds an owner after a full page of personal bases and clears the filter', async () => {
  const shared = base('Shared manual', {
    tenant_id: 'luna',
    permission: 'team',
  })
  mocks.list.mockImplementation(({ owner_ids }) => ({
    knowledgeBases: owner_ids ? [shared] : page,
    total: owner_ids ? 1 : 101,
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  }))
  await render()
  await click(buttonByText('Owner')!)
  expect(document.body.textContent).not.toContain('Invitation')
  const luna = [...document.querySelectorAll('[role=menuitemcheckbox]')].find(
    (el) => el.textContent === 'Luna1',
  )
  await click(luna!)
  expect(mocks.list.mock.lastCall?.[0]).toMatchObject({
    page: 1,
    owner_ids: ['luna'],
    page_size: 12,
  })
  expect(container.textContent).toContain('Shared manual')
  expect(container.textContent).not.toContain('Manuals')
  expect(
    container.querySelector('[data-slot="page-title-bar"]')?.textContent,
  ).toContain('1 knowledge base')
  await click(
    container.querySelector('[aria-label="Clear filters"]') ??
      buttonByText('Clear filters')!,
  )
  expect(mocks.list.mock.lastCall?.[0].owner_ids).toBeUndefined()
  expect(container.textContent).toContain('Manuals')
})

it('updates visible dates when the locale changes without a new list response', async () => {
  await render()
  await act(async () => {
    await changeLanguage('ko-KR')
  })
  const time = container.querySelector('time')!
  const full = new Intl.DateTimeFormat('ko-KR', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(new Date(time.dateTime))
  // The list says how long ago; the exact time is one hover away.
  expect(time.title).toBe(full)
  expect(time.textContent).not.toBe(full)
})

it('says how long ago a base changed', async () => {
  const hours = (count: number) => Date.now() - count * 3_600_000
  mocks.list.mockReturnValue({
    knowledgeBases: [
      base('Fresh', { update_time: hours(3) }),
      base('Older', { update_time: hours(24 * 75) }),
      base('Oldest', { update_time: hours(24 * 800) }),
    ],
    total: 3,
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  })
  await render()
  expect(
    [...container.querySelectorAll('time')].map((time) => time.textContent),
  ).toEqual(['3 hours ago', '2 months ago', '2 years ago'])
})

const search = async (query: string) => {
  const input = container.querySelector<HTMLInputElement>('input[type=search]')!
  input.focus()
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(input, query)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  return input
}

it('keeps the active search mounted while clearing a query with no matches', async () => {
  mocks.list.mockImplementation(({ keywords }) => ({
    knowledgeBases: keywords ? [] : page,
    total: keywords ? 0 : page.length,
    isLoading: false,
    isFetching: false,
    isPrevious: false,
    isError: false,
  }))
  await render()
  await search('absent')
  await act(async () => new Promise((resolve) => setTimeout(resolve, 350)))
  expect(container.textContent).toContain('No matching knowledge bases')
  const input = await search('')
  expect(container.querySelector('[data-slot="empty-start"]')).toBeNull()
  expect(
    container.querySelector('[data-slot="collection-skeleton"]'),
  ).not.toBeNull()
  expect(document.activeElement).toBe(input)
  await act(async () => new Promise((resolve) => setTimeout(resolve, 350)))
  expect(container.textContent).toContain('Manuals')
  expect(document.activeElement).toBe(input)
})

it('keeps prior results readable but inert while a new page is pending', async () => {
  mocks.list.mockImplementation(({ page: current }) => ({
    knowledgeBases: page,
    total: 40,
    isLoading: false,
    isFetching: current === 2,
    isPrevious: current === 2,
    isError: false,
  }))
  await render()
  await click(container.querySelector('[aria-label="Select Drafts"]')!)
  await click(container.querySelector('[aria-label="Next"]')!)
  const previous = container.querySelector('[aria-label="Select Drafts"]')!
  expect(previous.closest('[inert]')).not.toBeNull()
  expect(previous.closest('[aria-busy="true"]')).not.toBeNull()
  expect(
    buttonByText(
      'Delete',
      container.querySelector('[data-slot="bulk-action-bar"]')!,
    )?.disabled,
  ).toBe(true)
  await click(container.querySelector('[aria-label="Previous"]')!)
  expect(
    container.querySelector('[aria-label="Select Drafts"]')?.closest('[inert]'),
  ).toBeNull()
  expect(container.textContent).toContain('1 selected')
})

it('reads the last valid page when deleting the only base on a trailing page', async () => {
  let deleted = false
  mocks.list.mockImplementation(({ page: current }) => ({
    knowledgeBases: current === 1 ? page : deleted ? [] : [base('Latest')],
    total: deleted ? 12 : 13,
    isLoading: false,
    isFetching: false,
    isPrevious: false,
    isError: false,
  }))
  mocks.deleteKnowledge.mockImplementationOnce(async () => {
    deleted = true
  })
  await render()
  await click(container.querySelector('[aria-label="Next"]')!)
  await click(container.querySelector('[aria-label="Select Latest"]')!)
  await click(
    buttonByText(
      'Delete',
      container.querySelector('[data-slot="bulk-action-bar"]')!,
    )!,
  )
  await click(
    buttonByText('Delete', document.querySelector('[role="alertdialog"]')!)!,
  )
  expect(mocks.deleteKnowledge).toHaveBeenCalledExactlyOnceWith('Latest')
  expect(mocks.list.mock.lastCall?.[0].page).toBe(1)
  expect(container.textContent).toContain('Manuals')
  expect(container.querySelector('[data-slot="empty-start"]')).toBeNull()
})

it('offers retry instead of setup actions when the first page could not be read', async () => {
  const refetch = vi.fn()
  mocks.list.mockReturnValue({
    knowledgeBases: [],
    total: 0,
    isLoading: false,
    isError: true,
    refetch,
  })
  await render()
  expect(container.textContent).toContain("Couldn't load knowledge bases")
  expect(container.querySelector('[data-slot="empty-start"]')).toBeNull()
  await click(buttonByText('Retry', container)!)
  expect(refetch).toHaveBeenCalledOnce()
})

it('keeps stale selections removable when the owner request fails and retries in place', async () => {
  const retry = vi.fn()
  await render()
  await click(buttonByText('Owner')!)
  const option = [...document.querySelectorAll('[role=menuitemcheckbox]')].find(
    (el) => el.textContent === 'Luna1',
  )!
  mocks.owners.mockReturnValue({ isError: true, refetch: retry })
  await click(option)
  expect(document.body.textContent).toContain('luna')
  expect(container.textContent).toContain('Manuals')
  await click(buttonByText('Owner · Retry')!)
  expect(retry).toHaveBeenCalledTimes(1)
  await click(document.querySelector('[role=menuitemcheckbox]')!)
  expect(mocks.list.mock.lastCall?.[0].owner_ids).toBeUndefined()
})

it('distinguishes duplicate labels and uses the tenant ID for missing names', async () => {
  mocks.owners.mockReturnValue({
    data: [
      { id: 'tenant-a', label: 'Atlas', count: 3 },
      { id: 'tenant-b', label: 'Atlas', count: 2 },
      { id: 'unlabelled', label: '', count: 1 },
    ],
  })
  await render()
  await click(buttonByText('Owner')!)
  expect(
    [...document.querySelectorAll('[role=menuitemcheckbox]')].map(
      (el) => el.textContent,
    ),
  ).toEqual(['Atlas · tenant-a3', 'Atlas · tenant-b2', 'unlabelled1'])
})
