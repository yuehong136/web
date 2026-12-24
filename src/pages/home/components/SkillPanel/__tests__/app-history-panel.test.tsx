import { act } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  conversationAPI,
  type DialogConversationSummary,
} from '@/api/conversation'
import { SidebarConversations } from '@/components/layout/SidebarConversations'
import { createReactHarness } from '@/components/ui/__tests__/helpers/react-harness'
import { setProductLanguage } from '@/locales/i18n'
import { useHomeStore } from '@/stores/home'
import type { DialogApp } from '@/types/api'
import { AppHistoryPanel } from '../AppHistoryPanel'

const { render, cleanup } = createReactHarness()
const app = { id: 'app', name: 'Research' } as DialogApp
const DAY = 24 * 60 * 60 * 1000
let client: QueryClient
let stored: DialogConversationSummary[]

const settle = () =>
  act(async () => new Promise((done) => setTimeout(done, 20)))
const show = (node: React.ReactNode) =>
  render(<QueryClientProvider client={client}>{node}</QueryClientProvider>)
const panel = (searchTerm = '') => (
  <AppHistoryPanel
    app={app}
    searchTerm={searchTerm}
    onSelectNew={() => undefined}
    onSelectConversation={() => undefined}
  />
)
const rows = () =>
  [...document.querySelectorAll('[data-picker-item]')].map(
    (row) => row.querySelector('span')?.textContent,
  )

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  await setProductLanguage('en-US')
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const now = Date.now()
  // Forty from today, then one a day going back.
  stored = Array.from({ length: 240 }, (_, index) => ({
    id: `c-${index + 1}`,
    name: index === 219 ? 'Tide tables' : `Conversation ${index + 1}`,
    update_time: index < 40 ? now - index : now - (index - 38) * DAY,
  }))
  vi.spyOn(conversationAPI, 'getConversationPage').mockImplementation(
    async (_app, { page = 1, pageSize = 30 } = {}) => {
      const sessions = stored.slice((page - 1) * pageSize, page * pageSize)
      return { sessions, hasMore: sessions.length === pageSize }
    },
  )
  useHomeStore.getState().reset()
})
afterEach(async () => {
  await cleanup()
  client.clear()
  useHomeStore.getState().reset()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('finds a conversation by title beyond the loaded page', async () => {
  await show(panel())
  await settle()
  expect(rows()).toHaveLength(30)
  expect(conversationAPI.getConversationPage).toHaveBeenCalledOnce()

  await show(panel('tide'))
  // Nothing on the loaded page matches: still looking, not "no match".
  expect(document.body.textContent).not.toContain('No matching conversations')
  await settle()
  expect(rows()).toEqual(['Tide tables'])
  await show(panel('no such title'))
  await settle()
  expect(document.body.textContent).toContain('No matching conversations')

  await show(panel())
  expect(rows()).toHaveLength(30)
})

it('says when a search could not read every conversation', async () => {
  await show(panel())
  await settle()
  vi.mocked(conversationAPI.getConversationPage).mockImplementation(
    async (_app, { page = 1 } = {}) => {
      if (page > 1) throw new Error('offline')
      return { sessions: stored.slice(0, 100), hasMore: true }
    },
  )
  await show(panel('conversation'))
  await settle()
  expect(rows()).toHaveLength(100)
  expect(document.querySelector('[role="alert"]')?.textContent).toBe(
    'Couldn’t load more',
  )
})

it('marks and dates the open conversation in the sidebar before its page is loaded', async () => {
  vi.spyOn(conversationAPI, 'getConversationDetail').mockImplementation(
    async (_app, id) => ({
      ...stored.find((item) => item.id === id)!,
      messages: [],
      reference: [],
    }),
  )
  useHomeStore.getState().selectApp(app, 'c-220')
  await show(
    <SidebarConversations
      appId="app"
      appName="Research"
      currentConversationId="c-220"
      onSelectConversation={() => undefined}
      onCreateNew={() => undefined}
      isCollapsed={false}
    />,
  )
  // The list first, then the conversation it does not have.
  await settle()
  await settle()
  const current = document.querySelectorAll('[aria-current="page"]')
  expect(current).toHaveLength(1)
  expect(current[0].textContent).toContain('Tide tables')
  expect(current[0].closest('section')?.getAttribute('aria-label')).toBe(
    'Earlier',
  )
  // Every other loaded row is from today, whatever else is still unloaded.
  expect(
    [...document.querySelectorAll('section')].map((section) => [
      section.getAttribute('aria-label'),
      section.querySelectorAll('li').length,
    ]),
  ).toEqual([
    ['Today', 30],
    ['Earlier', 1],
  ])
  expect(document.body.textContent).toContain('31+')
})
