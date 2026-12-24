import { act, useEffect } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  conversationAPI,
  type ConversationPage,
  type DialogConversationSummary,
} from '@/api/conversation'
import { createReactHarness } from '@/components/ui/__tests__/helpers/react-harness'
import { useHomeStore } from '@/stores/home'
import type { DialogApp } from '@/types/api'
import {
  changeConversationLists,
  useFetchConversationsByDialog,
} from '../use-chat-request'
import { useConversationTitles } from '../use-conversation-titles'

const { render, cleanup } = createReactHarness()
let client: QueryClient
/** The server's list, newest first, as the route orders it. */
let stored: DialogConversationSummary[]
let list: ReturnType<typeof useFetchConversationsByDialog>
let titles: ReturnType<typeof useConversationTitles>
const requests = vi.spyOn(conversationAPI, 'getConversationPage')

const session = (number: number): DialogConversationSummary => ({
  id: `c-${number}`,
  name: `Conversation ${number}`,
  update_time: 10_000 - number,
})
const range = (count: number) =>
  Array.from({ length: count }, (_, index) => session(index + 1))
const cut = (page = 1, size = 30): ConversationPage => {
  const sessions = stored.slice((page - 1) * size, page * size)
  return { sessions, hasMore: sessions.length === size }
}
const settle = () =>
  act(async () => new Promise((done) => setTimeout(done, 20)))
const ids = () => list.conversations.map(({ id }) => id)
const pagesAsked = () => requests.mock.calls.map(([, options]) => options?.page)

function List() {
  const value = useFetchConversationsByDialog('app')
  useEffect(() => {
    list = value
  })
  return null
}
function Titles({ apps }: { apps: string[] }) {
  const value = useConversationTitles(apps)
  useEffect(() => {
    titles = value
  })
  return null
}
const show = (node: React.ReactNode) =>
  render(<QueryClientProvider client={client}>{node}</QueryClientProvider>)

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  stored = range(70)
  requests
    .mockReset()
    .mockImplementation(async (_app, { page, pageSize } = {}) =>
      cut(page, pageSize),
    )
  useHomeStore.getState().reset()
})
afterEach(async () => {
  await cleanup()
  client.clear()
  useHomeStore.getState().reset()
  vi.unstubAllGlobals()
})

it('asks for one page and joins the next ones without repeating a row', async () => {
  await show(<List />)
  await settle()
  expect(pagesAsked()).toEqual([1])
  expect(ids()).toHaveLength(30)
  expect(list.paging.hasMore).toBe(true)

  // An older conversation is answered: it moves up and shifts every page.
  stored = [stored[60], ...stored.slice(0, 60), ...stored.slice(61)]
  await act(async () => list.paging.onLoadMore())
  await settle()
  expect(pagesAsked()).toEqual([1, 2])
  expect(new Set(ids()).size).toBe(ids().length)
  expect(ids()).toHaveLength(59)
  expect(ids().slice(28, 32)).toEqual(['c-29', 'c-30', 'c-31', 'c-32'])

  await act(async () => list.paging.onLoadMore())
  await settle()
  expect(list.paging.hasMore).toBe(false)
  await act(async () => list.paging.onLoadMore())
  await settle()
  expect(pagesAsked()).toEqual([1, 2, 3])
})

it('keeps the rows while a later page fails, and asks for it again', async () => {
  await show(<List />)
  await settle()
  requests.mockRejectedValueOnce(new Error('offline'))
  await act(async () => list.paging.onLoadMore())
  await settle()
  expect(list.paging.failed).toBe(true)
  expect(list.isError).toBe(false)
  expect(ids()).toHaveLength(30)

  await act(async () => list.paging.onLoadMore())
  await settle()
  expect(list.paging.failed).toBe(false)
  expect(ids()).toHaveLength(60)
})

it('lists the open conversation before its page is loaded, once', async () => {
  const detail = vi
    .spyOn(conversationAPI, 'getConversationDetail')
    .mockImplementation(async (_app, id) => ({
      ...stored.find((item) => item.id === id)!,
      messages: [],
      reference: [],
    }))
  useHomeStore.getState().selectApp({ id: 'app' } as DialogApp, 'c-45')
  await show(<List />)
  await settle()
  expect(detail).toHaveBeenCalledExactlyOnceWith('app', 'c-45')
  expect(ids()).toHaveLength(31)
  expect(list.conversations.at(-1)).toMatchObject({
    id: 'c-45',
    name: 'Conversation 45',
    update_time: 9_955,
  })

  await act(async () => list.paging.onLoadMore())
  await settle()
  expect(ids().filter((id) => id === 'c-45')).toHaveLength(1)
  expect(ids()).toHaveLength(60)

  // One that is already listed is not read a second time.
  await act(async () => useHomeStore.getState().selectConversation('c-2'))
  await settle()
  expect(detail).toHaveBeenCalledOnce()
})

it('does not let a page request cancel a refresh', async () => {
  await show(<List />)
  await settle()
  let finish: (page: ConversationPage) => void = () => {}
  requests.mockImplementationOnce(
    () => new Promise((resolve) => (finish = resolve)),
  )
  await act(async () => void list.refetch())
  await act(async () => list.paging.onLoadMore())
  expect(pagesAsked()).toEqual([1, 1])
  await act(async () => finish({ ...cut(), sessions: range(30) }))
  await settle()
  await act(async () => list.paging.onLoadMore())
  await settle()
  expect(pagesAsked()).toEqual([1, 1, 2])
})

it('shows created, renamed and removed conversations at once, then follows the server', async () => {
  await show(<List />)
  await settle()
  await act(async () => list.paging.onLoadMore())
  await settle()
  // Refreshes stay open, so only the confirmed change can alter the list.
  const waiting: (() => void)[] = []
  requests.mockImplementation(
    (_app, { page, pageSize } = {}) =>
      new Promise((resolve) => {
        waiting.push(() => resolve(cut(page, pageSize)))
      }),
  )
  const refresh = async () => {
    while (waiting.length) {
      waiting.shift()!()
      await settle()
    }
  }

  stored = [{ ...session(0), name: 'New topic' }, ...stored]
  await act(async () =>
    changeConversationLists(client, 'app', {
      type: 'created',
      session: { ...stored[0], messages: [], reference: [] },
    }),
  )
  await settle()
  expect(ids()[0]).toBe('c-0')
  expect(ids()).toHaveLength(61)
  await refresh()
  expect(ids()).toHaveLength(60)
  expect(ids().at(-1)).toBe('c-59')

  stored = stored.map((item) =>
    item.id === 'c-40' ? { ...item, name: 'Renamed' } : item,
  )
  await act(async () =>
    changeConversationLists(client, 'app', {
      type: 'renamed',
      id: 'c-40',
      name: 'Renamed',
    }),
  )
  await settle()
  expect(list.conversations.find(({ id }) => id === 'c-40')?.name).toBe(
    'Renamed',
  )
  await refresh()

  stored = stored.filter(({ id }) => id !== 'c-3')
  await act(async () =>
    changeConversationLists(client, 'app', { type: 'removed', id: 'c-3' }),
  )
  await settle()
  expect(ids()).not.toContain('c-3')
  expect(ids()).toHaveLength(59)
  // A page that lost a row is still a full page: more follows it.
  expect(list.paging.hasMore).toBe(true)
  await refresh()
  // The row that moved up into the loaded pages is there, not skipped.
  expect(ids()).toHaveLength(60)
  expect(ids().at(-1)).toBe('c-60')
})

it('reads every page for a title search, showing each as it arrives', async () => {
  stored = range(230)
  const waiting: (() => void)[] = []
  requests.mockImplementation(
    (_app, { page, pageSize } = {}) =>
      new Promise((resolve) => {
        waiting.push(() => resolve(cut(page, pageSize)))
      }),
  )
  await show(<Titles apps={['app']} />)
  expect(titles).toMatchObject({ isSearching: true, lists: [[]] })
  await act(async () => waiting.shift()!())
  await settle()
  expect(titles.lists[0]).toHaveLength(100)
  expect(titles.isSearching).toBe(true)

  // Search cleared halfway: reading stops and the part is not taken for all.
  const { signal } = requests.mock.calls[1][1]!
  await show(<Titles apps={[]} />)
  expect(signal?.aborted).toBe(true)
  await act(async () => waiting.shift()!())
  await settle()
  expect(pagesAsked()).toEqual([1, 2])

  await show(<Titles apps={['app']} />)
  expect(titles.lists[0]).toHaveLength(100)
  expect(titles.isSearching).toBe(true)
  while (waiting.length) {
    await act(async () => waiting.shift()!())
    await settle()
  }
  expect(titles.lists[0]).toHaveLength(230)
  expect(titles.isSearching).toBe(false)
  expect(pagesAsked()).toEqual([1, 2, 1, 2, 3])

  // The next search uses what has been read.
  await show(<Titles apps={[]} />)
  await show(<Titles apps={['app']} />)
  await settle()
  expect(titles.lists[0]).toHaveLength(230)
  expect(requests).toHaveBeenCalledTimes(5)
})
