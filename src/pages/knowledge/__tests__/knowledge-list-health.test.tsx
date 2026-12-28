import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { changeLanguage } from '@/locales/i18n'
import { KnowledgeListPage } from '../KnowledgeListPage'
import type { KnowledgeListItem } from '../list/types'
import { knowledgeKeys } from '@/hooks/use-knowledge-request'
import { getParsingHealth } from '../list/utils'

const mocks = vi.hoisted(() => ({ list: vi.fn(), owners: vi.fn() }))
vi.mock('@/hooks/use-team-request', () => ({
  useFetchJoinedTeams: () => ({
    joinedTeams: [{ tenant_id: 'luna', nickname: 'Luna', role: 'normal' }],
  }),
}))
vi.mock('@/api/knowledge', () => ({
  knowledgeAPI: { knowledgeBase: { list: mocks.list, owners: mocks.owners } },
}))

const base = (id: string, counts: Partial<KnowledgeListItem> = {}) =>
  ({
    id,
    name: id,
    tenant_id: 'tenant',
    permission: 'me',
    doc_num: 10,
    chunk_num: 0,
    token_num: 0,
    parser_id: 'naive',
    embd_id: 'bge-m3',
    update_time: 1_763_000_000_000,
    ...counts,
  }) as KnowledgeListItem
const counts = (
  done: number,
  running: number,
  failed: number,
  unstarted = 0,
  cancelled = 0,
) => ({
  done_count: done,
  running_count: running,
  fail_count: failed,
  unstart_count: unstarted,
  cancel_count: cancelled,
})

let root: Root
let container: HTMLDivElement
let client: QueryClient
let visibility: DocumentVisibilityState
const rowOf = (name: string) =>
  [
    ...container.querySelectorAll(
      '[data-slot="resource-row"], [data-slot="resource-card"]',
    ),
  ].find((row) => row.textContent?.includes(name))!
const wait = (ms: number) =>
  act(async () => void (await vi.advanceTimersByTimeAsync(ms)))
const answer = (...kbs: KnowledgeListItem[]) =>
  mocks.list.mockResolvedValue({ kbs, total: kbs.length })

async function render() {
  const router = createMemoryRouter(
    [
      { path: '/knowledge', element: <KnowledgeListPage /> },
      { path: '/knowledge/:id/documents', element: <h1>Documents</h1> },
    ],
    { initialEntries: ['/knowledge'] },
  )
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    ),
  )
  await wait(10)
  return router
}

beforeEach(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  await changeLanguage('en-US')
  vi.useFakeTimers()
  mocks.list.mockReset()
  mocks.owners
    .mockReset()
    .mockResolvedValue([{ id: 'luna', label: 'Luna', count: 1 }])
  visibility = 'visible'
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(
    () => visibility,
  )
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
  vi.restoreAllMocks()
})

it('shows progress and failures only on bases that have them, each leading to its documents', async () => {
  answer(
    base('Reading', counts(6, 3, 1, 2)),
    base('Ready', counts(10, 0, 0)),
    base('Untouched', counts(0, 0, 0, 10)),
    // A service without the option leaves the counts out: unknown, not zero.
    base('Unknown'),
  )
  const router = await render()
  expect(mocks.list.mock.lastCall?.[0]).toMatchObject({
    include_parsing_status: true,
  })
  const reading = rowOf('Reading')
  expect(reading.textContent).toContain('6 of 12 documents ready')
  expect(
    [...reading.querySelectorAll<HTMLElement>('[data-part]')].map((part) => [
      part.dataset.part,
      part.style.flexGrow,
    ]),
  ).toEqual([
    ['done', '6'],
    ['running', '3'],
    ['failed', '1'],
    ['waiting', '2'],
  ])
  for (const name of ['Ready', 'Untouched', 'Unknown'])
    expect(rowOf(name).querySelector('.knowledge-health')).toBeNull()

  const [running, failed] = reading.querySelectorAll('a')
  expect(running.textContent).toBe('3 in progress')
  expect(running.getAttribute('href')).toBe(
    '/knowledge/Reading/documents?status=1',
  )
  expect(failed.textContent).toBe('1 failed')
  await act(async () => failed.click())
  expect(router.state.location.pathname + router.state.location.search).toBe(
    '/knowledge/Reading/documents?status=4',
  )
})

it('asks again while a base is being read, and stops when it is done', async () => {
  answer(base('Reading', counts(6, 1, 0)))
  await render()
  expect(mocks.list).toHaveBeenCalledTimes(1)
  await wait(5000)
  expect(mocks.list).toHaveBeenCalledTimes(2)
  answer(base('Reading', counts(7, 0, 0)))
  await wait(5000)
  expect(mocks.list).toHaveBeenCalledTimes(3)
  expect(container.querySelector('.knowledge-health')).toBeNull()
  await wait(30_000)
  expect(mocks.list).toHaveBeenCalledTimes(3)
})

it('does not ask again for failures alone, nor while the page is hidden', async () => {
  answer(base('Broken', counts(6, 0, 2)))
  await render()
  await wait(30_000)
  expect(mocks.list).toHaveBeenCalledTimes(1)
  await act(async () => root.render(null))
  client.clear()
  mocks.list.mockClear()
  answer(base('Reading', counts(6, 1, 0)))
  await render()
  visibility = 'hidden'
  await act(
    async () => void window.dispatchEvent(new Event('visibilitychange')),
  )
  await wait(30_000)
  expect(mocks.list).toHaveBeenCalledTimes(1)
})

it('treats partly missing or malformed counts as unknown', () => {
  expect(getParsingHealth(base('a', { running_count: 2 }))).toBeNull()
  expect(
    getParsingHealth(base('a', { ...counts(1, 1, 1), done_count: -1 })),
  ).toBeNull()
  expect(getParsingHealth(base('a', counts(4, 0, 1, 2, 3)))).toEqual({
    done: 4,
    running: 0,
    failed: 1,
    waiting: 5,
    total: 10,
  })
})

it('refreshes owner counts on list invalidation, not each document poll', async () => {
  answer(base('Reading', counts(6, 1, 0)))
  await render()
  expect(mocks.owners).toHaveBeenCalledTimes(1)
  await wait(5000)
  expect(mocks.list).toHaveBeenCalledTimes(2)
  expect(mocks.owners).toHaveBeenCalledTimes(1)
  await act(async () => {
    await client.invalidateQueries({ queryKey: knowledgeKeys.lists() })
  })
  await wait(10)
  expect(mocks.owners).toHaveBeenCalledTimes(2)
  expect(knowledgeKeys.owners('one')).not.toEqual(knowledgeKeys.owners('two'))
})
