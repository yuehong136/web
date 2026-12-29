import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useScrollMemory } from '@/hooks/use-scroll-memory'
import type { Document } from '@/types/api'
import { SEARCH_DEBOUNCE_MS } from '../constants'
import { useDocumentListState } from '../hooks/use-document-list-state'

const mocks = vi.hoisted(() => ({ list: vi.fn(), getFilter: vi.fn() }))
vi.mock('@/api/knowledge', () => ({
  knowledgeAPI: { document: { list: mocks.list, getFilter: mocks.getFilter } },
}))

const TOTAL = 60
let total: number
/** Names each row after the request it answers. */
const answer = (params: {
  kb_id: string
  page: number
  page_size: number
  keywords: string
  filter_params: { run_status?: string[] }
}) => {
  const { kb_id, page, page_size, keywords, filter_params } = params
  const scope = [kb_id, keywords, ...(filter_params.run_status ?? [])].join('/')
  return {
    total,
    docs:
      (page - 1) * page_size >= total
        ? []
        : ([{ id: `${scope}#${page}`, run: '3' }] as Document[]),
  }
}

let root: Root
let container: HTMLDivElement
let client: QueryClient
let state: ReturnType<typeof useDocumentListState>
let router: ReturnType<typeof createMemoryRouter>
let scroller: HTMLDivElement

const show = (value: typeof state) => {
  state = value
}

function Harness() {
  const list = useDocumentListState()
  show(list)
  const { ref, onScroll } = useScrollMemory<HTMLDivElement>(
    list.documents.length > 0 && !list.isStale,
  )
  return (
    <div
      ref={(node) => {
        ref.current = node
        if (node) scroller = node
      }}
      onScroll={onScroll}
    />
  )
}

const wait = (ms: number) =>
  act(async () => void (await vi.advanceTimersByTimeAsync(ms)))
const change = async (run: () => void) => {
  await act(async () => run())
  await wait(10)
}
const address = () => router.state.location.search
const rows = () => state.documents.map((doc) => doc.id)
async function scrollTo(top: number) {
  scroller.scrollTop = top
  await act(async () => void scroller.dispatchEvent(new Event('scroll')))
}

async function render(...entries: string[]) {
  router = createMemoryRouter(
    [
      { path: '/knowledge/:id/documents', element: <Harness /> },
      { path: '/elsewhere', element: <h1>Elsewhere</h1> },
    ],
    { initialEntries: entries, initialIndex: entries.length - 1 },
  )
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    ),
  )
  await wait(10)
}

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  vi.useFakeTimers()
  total = TOTAL
  mocks.list.mockReset().mockImplementation(async (params) => answer(params))
  mocks.getFilter.mockReset().mockResolvedValue({
    filter: { suffix: { pdf: 3 }, run_status: { '3': 2, '4': 1 } },
    total: TOTAL,
  })
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})
afterEach(async () => {
  await act(async () => root.unmount())
  client.clear()
  container.remove()
  vi.useRealTimers()
})

it('resets the page and requests the latest changes when sorting by modification time', async () => {
  await render('/knowledge/kb/documents?page=2&sort=largest')
  expect(state.sort).toBe('newest')
  expect(mocks.list).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ page: 2, orderby: 'create_time', desc: true }),
  )

  await change(() => state.setSort('updated'))
  expect(address()).toBe('?sort=updated')
  expect(mocks.list).toHaveBeenLastCalledWith(
    expect.objectContaining({ page: 1, orderby: 'update_time', desc: true }),
  )
})

it('opens on the page, filters and search its address names', async () => {
  await render(
    '/knowledge/kb/documents?q=report&page=2&size=10&sort=name&type=pdf&status=4',
  )
  expect(mocks.list).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({
      page: 2,
      page_size: 10,
      keywords: 'report',
      orderby: 'name',
      desc: false,
      filter_params: expect.objectContaining({
        suffix: ['pdf'],
        run_status: ['4'],
      }),
    }),
  )
  expect(state.searchKeywords).toBe('report')
})

it('goes back through pages and filters to the same rows at the same height', async () => {
  await render('/elsewhere', '/knowledge/kb/documents')
  await change(() => state.setPage(2))
  await scrollTo(340)
  await change(() => state.setFilterValue({ type: [], run: ['4'] }))
  expect(address()).toBe('?status=4')
  expect(scroller.scrollTop).toBe(0)
  await scrollTo(120)
  await change(() => void router.navigate(-1))
  expect(address()).toBe('?page=2')
  expect(rows()).toEqual(['kb/#2'])
  expect(scroller.scrollTop).toBe(340)
  await change(() => void router.navigate(1))
  expect(scroller.scrollTop).toBe(120)
  await change(() => void router.navigate(-2))
  expect(address()).toBe('')
  await change(() => void router.navigate(-1))
  expect(router.state.location.pathname).toBe('/elsewhere')
})

it('writes typing over the same history entry, once it pauses', async () => {
  await render('/elsewhere', '/knowledge/kb/documents?page=2&import=1')
  for (const text of ['r', 're', 'rep']) {
    await change(() => state.setSearchKeywords(text))
    expect(state.searchKeywords).toBe(text)
  }
  expect(address()).toBe('?page=2&import=1')
  await wait(SEARCH_DEBOUNCE_MS)
  expect(address()).toBe('?import=1&q=rep')
  expect(mocks.list.mock.calls.map(([params]) => params.keywords)).toEqual([
    '',
    'rep',
  ])
  // Text typed while the address catches up stays in the box.
  await change(() => state.setSearchKeywords('repo'))
  expect(state.searchKeywords).toBe('repo')
  await wait(SEARCH_DEBOUNCE_MS)
  await change(() => void router.navigate(-1))
  expect(router.state.location.pathname).toBe('/elsewhere')
})

it('waits for an input method to finish before it searches', async () => {
  await render('/knowledge/kb/documents')
  await change(() => {
    state.setSearchComposing(true)
    state.setSearchKeywords("he'tong")
  })
  await wait(SEARCH_DEBOUNCE_MS * 4)
  expect(address()).toBe('')
  // Nothing is being looked for yet: the rows are still the right ones.
  expect(state.isStale).toBe(false)
  expect(state.settledFiltered).toBe(false)
  await change(() => {
    state.setSearchKeywords('合同')
    state.setSearchComposing(false)
  })
  expect(state.isStale).toBe(true)
  await wait(SEARCH_DEBOUNCE_MS)
  expect(new URLSearchParams(address()).get('q')).toBe('合同')
  expect(mocks.list).toHaveBeenCalledTimes(2)
})

it('keeps the previous rows on screen but out of reach until the next arrive', async () => {
  await render('/knowledge/kb/documents')
  await change(() => state.selectDoc('kb/#1', true))
  expect(state.selectedDocuments).toHaveLength(1)
  const next = Promise.withResolvers<ReturnType<typeof answer>>()
  mocks.list.mockReturnValueOnce(next.promise)
  await change(() => state.setPage(2))
  expect(state.isStale).toBe(true)
  expect(state.isLoading).toBe(false)
  expect(rows()).toEqual(['kb/#1'])
  expect(state.selectedDocuments).toHaveLength(0)
  await change(() => state.setSelectedDocs(['kb/#1']))
  await change(() => state.selectDoc('kb/#1', true))
  expect(state.selectedDocs.size).toBe(0)
  await change(() =>
    next.resolve({
      total: TOTAL,
      docs: [{ id: 'kb/#2', run: '3' }] as Document[],
    }),
  )
  expect(state.isStale).toBe(false)
  expect(state.selectedDocs.size).toBe(0)
  // Going back shows the page again, not what was selected on it.
  await change(() => void router.navigate(-1))
  expect(rows()).toEqual(['kb/#1'])
  expect(state.selectedDocs.size).toBe(0)
})

it('never shows the rows of another knowledge base', async () => {
  await render('/knowledge/kb/documents')
  mocks.list.mockReturnValue(new Promise(() => {}))
  await change(() => void router.navigate('/knowledge/other/documents'))
  expect(rows()).toEqual([])
  expect(state.isLoading).toBe(true)
})

it('moves to the last page when the address points past it', async () => {
  await render('/elsewhere', '/knowledge/kb/documents?page=9')
  await wait(10)
  expect(address()).toBe('?page=3')
  expect(rows()).toEqual(['kb/#3'])
  await change(() => void router.navigate(-1))
  expect(router.state.location.pathname).toBe('/elsewhere')
})

it('loads the page before when the last one loses its rows, and never looks empty', async () => {
  await render('/knowledge/kb/documents?page=3')
  expect(rows()).toEqual(['kb/#3'])
  // Its documents were deleted; the first two pages are still there.
  total = 40
  const previous = Promise.withResolvers<ReturnType<typeof answer>>()
  mocks.list
    .mockImplementationOnce(async (params) => answer(params))
    .mockReturnValueOnce(previous.promise)
  await change(() => void state.refetch())
  await wait(10)
  expect(address()).toBe('?page=2')
  expect(rows()).toEqual([])
  expect(state.isLoading).toBe(true)
  await change(() =>
    previous.resolve({
      total,
      docs: [{ id: 'kb/#2', run: '3' }] as Document[],
    }),
  )
  expect(state.isLoading).toBe(false)
  expect(rows()).toEqual(['kb/#2'])
})

it('drops a filter value the knowledge base does not have', async () => {
  await render('/knowledge/kb/documents?type=pages&status=4&page=2')
  await wait(10)
  expect(address()).toBe('?status=4')
  expect(state.filterValue).toMatchObject({ type: [], run: ['4'] })
})

it('counts values per field and keeps the same selection across pagination and history', async () => {
  const metadata = { author: { Ada: 2, Grace: 1 }, topic: { Search: 1 } }
  mocks.getFilter.mockResolvedValue({ filter: { metadata }, total: TOTAL })
  await render('/knowledge/kb/documents?page=2')
  const selection = { author: ['Ada', 'Grace'], topic: ['Search'] }
  await change(() => state.setFilterValue({ metadata: selection }))
  expect(state.filterCount).toBe(3)
  expect(address()).toBe('')
  expect(mocks.list).toHaveBeenLastCalledWith(
    expect.objectContaining({
      page: 1,
      filter_params: expect.objectContaining({ metadata: selection }),
    }),
  )
  await change(() => state.setFilterValue({ metadata: { topic: ['Search'] } }))
  expect(state.filterCount).toBe(1)
  await change(() => state.setFilterValue({ metadata: {} }))
  expect(state.filterCount).toBe(0)
  expect(router.state.location.state).toBeNull()
  await change(() => void router.navigate(-1))
  expect(state.filterCount).toBe(1)
  expect(state.filterValue.metadata).toEqual({ topic: ['Search'] })
  await change(() => void router.navigate(-1))
  expect(state.filterCount).toBe(3)
  await change(() => void router.navigate(1))
  expect(state.filterCount).toBe(1)
})
