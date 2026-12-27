import { act, useEffect } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { conversationAPI, type ConversationSession } from '@/api/conversation'
import { dialogAPI } from '@/api/dialog'
import { useHomeActivity } from '@/lib/chat-runs/home-activity'
import { toast } from '@/lib/toast'
import { setProductLanguage } from '@/locales/i18n'
import { APIError } from '@/api/client'
import { useAuthStore } from '@/stores/auth'
import { useHomeStore } from '@/stores/home'
import type { DialogApp } from '@/types/api'
import type { ChatSection } from '../components/ChatSection'
import {
  deferred,
  delta,
  done,
  openStream,
} from '../hooks/__tests__/stream-fixtures'
import { currentHomeSession, resetHomeSession } from '../session/home-session'
import { openAnswers, person, settled } from '../session/__tests__/home-visit'
import { streamMCPAgentChat } from '../utils/mcp-agent-stream'
import { createHomeRouter, HomeApp } from './home-router'

// The address says which conversation is open: after a reload, on the way back
// and forward, and from the moment a new conversation has an id.

type Section = Parameters<typeof ChatSection>[0]
let section: Section
let view: 'welcome' | 'conversation'
let mounts = 0

vi.mock('../utils/mcp-agent-stream', () => ({ streamMCPAgentChat: vi.fn() }))
vi.mock('@/lib/idle', () => ({ whenSettled: () => () => undefined }))
vi.mock('../hooks/use-starting-model', () => ({
  useStartingModel: () => undefined,
}))
vi.mock('../components/WelcomeSection', () => ({
  WelcomeSection: (props: Section) => {
    section = props
    view = 'welcome'
    return <textarea aria-label="welcome" />
  },
}))
vi.mock('../components/ChatSection', () => ({
  ChatSection: (props: Section) => {
    section = props
    view = 'conversation'
    useEffect(() => {
      mounts += 1
    }, [])
    return props.isLoadingHistory ? <p>loading</p> : null
  },
}))

const app = { id: 'app', name: 'App', status: '1' } as DialogApp
const saved = (id: string): ConversationSession => ({
  id,
  messages: [{ id: `${id}-q`, role: 'user', content: `asked in ${id}` }],
  reference: [],
})
const detail = vi.spyOn(conversationAPI, 'getConversationDetail')
const missing = () => new APIError(200, '102', 'Session not found!')

let host: HTMLDivElement
let root: Root
let router: ReturnType<typeof createHomeRouter>
const place = () => router.state.location.pathname
const open = (entry: string) => {
  router = createHomeRouter(entry)
  root = createRoot(host)
  return settled(() => root.render(<HomeApp router={router} />))
}
const go = (to: string | number, state?: object) =>
  settled(() =>
    typeof to === 'number'
      ? router.navigate(to)
      : router.navigate(to, { state }),
  )
/** Everything held in memory goes; the address stays. */
const reload = async () => {
  const entry = place()
  await act(async () => root.unmount())
  resetHomeSession()
  await open(entry)
}
const type = (text: string) => settled(() => section.onInputChange(text))
const send = () => settled(() => section.onSend())
const contents = () =>
  currentHomeSession()
    .transcript.getMessages()
    .map(({ content }) => content)
const button = (name: string) =>
  [...host.querySelectorAll('button')].find(
    ({ textContent }) => textContent === name,
  )!

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  await setProductLanguage('en-US')
  mounts = 0
  detail.mockReset().mockImplementation(async (_app, id) => saved(id))
  vi.spyOn(dialogAPI, 'list').mockResolvedValue({ dialogs: [app], total: 1 })
  vi.spyOn(toast, 'error').mockReturnValue(1)
  useHomeStore.getState().reset()
  useHomeStore.getState().setSelectedModelId('model-a')
  useAuthStore.setState({ user: person('a'), token: 'token-a' })
  resetHomeSession()
  host = document.createElement('div')
  document.body.append(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  resetHomeSession()
  host.remove()
  useAuthStore.setState({ user: null, token: null })
  vi.unstubAllGlobals()
})

it('shows the conversation again after a reload, never the welcome page', async () => {
  const loaded = deferred<ConversationSession>()
  detail.mockReturnValue(loaded.promise)
  await open('/home/app/one')
  expect(detail).toHaveBeenCalledExactlyOnceWith('app', 'one')
  expect(view).toBe('conversation')
  expect(host.textContent).toBe('loading')
  await settled(() => loaded.resolve(saved('one')))
  expect(contents()).toEqual(['asked in one'])

  await reload()
  expect(place()).toBe('/home/app/one')
  expect(view).toBe('conversation')
  expect(contents()).toEqual(['asked in one'])
  expect(host.querySelector('textarea')).toBeNull()
})

it('answers in the app of the address, whatever the composer was set to', async () => {
  useHomeStore.getState().selectApp({ id: 'other', name: 'Other' } as DialogApp)
  const answer = openStream()
  const ask = vi
    .spyOn(conversationAPI, 'completion')
    .mockResolvedValue(answer.response)
  await open('/home/app/one')
  await type('next')
  await send()
  expect(ask.mock.calls[0][0]).toMatchObject({
    chat_id: 'app',
    session_id: 'one',
  })
  await settled(() => answer.close())
})

it('moves between conversations with Back and Forward, each at its own place', async () => {
  await open('/home/app/one')
  const at = (id: string) => ({ at: 'read', row: { id, offset: -20 } }) as const
  section.scrollMemory!.write(at('one'))
  await type('unsent in one')
  await go('/home/app/two')
  expect(contents()).toEqual(['asked in two'])
  expect(section.scrollMemory!.read()).toBeNull()
  expect(section.inputValue).toBe('')
  section.scrollMemory!.write(at('two'))
  await go('/home')
  expect(view).toBe('welcome')
  expect(contents()).toEqual([])

  await go(-1)
  expect(contents()).toEqual(['asked in two'])
  expect(section.scrollMemory!.read()).toEqual(at('two'))
  await go(-1)
  expect(contents()).toEqual(['asked in one'])
  expect(section.scrollMemory!.read()).toEqual(at('one'))
  expect(section.inputValue).toBe('unsent in one')
  await go(1)
  expect(contents()).toEqual(['asked in two'])
})

it('gives a new conversation its address without interrupting anything', async () => {
  useHomeStore.getState().selectApp(app)
  const created = deferred<ConversationSession>()
  vi.spyOn(conversationAPI, 'createConversation').mockReturnValue(
    created.promise,
  )
  const answer = openStream()
  vi.spyOn(conversationAPI, 'completion').mockResolvedValue(answer.response)
  await open('/home')
  await type('first')
  await send()
  await type('written meanwhile')
  expect(mounts).toBe(1)
  const { threadId } = section
  await settled(() =>
    created.resolve({ id: 'fresh', messages: [], reference: [] }),
  )

  expect(place()).toBe('/home/app/fresh')
  // With replace: Back does not lead to an empty page.
  expect(router.state.historyAction).toBe('REPLACE')
  await settled(() => answer.push(delta('half')))
  await settled(() => section.onQueue!(section.inputValue))
  expect(mounts).toBe(1)
  expect(section.threadId).toBe(threadId)
  expect(section.inputValue).toBe('')
  expect(section.queue!.items.map(({ text }) => text)).toEqual([
    'written meanwhile',
  ])
  expect(contents()).toEqual(['first', 'half'])
  expect(section.isStreaming).toBe(true)
  // It is on screen already and is not read back.
  expect(detail).not.toHaveBeenCalled()
  await settled(() => answer.push(done))
})

it('carries the text written while the conversation was being created', async () => {
  useHomeStore.getState().selectApp(app)
  const created = deferred<ConversationSession>()
  vi.spyOn(conversationAPI, 'createConversation').mockReturnValue(
    created.promise,
  )
  vi.spyOn(conversationAPI, 'completion').mockResolvedValue(
    openStream().response,
  )
  await open('/home')
  await type('first')
  await send()
  await type('written meanwhile')
  await settled(() =>
    created.resolve({ id: 'fresh', messages: [], reference: [] }),
  )
  expect(place()).toBe('/home/app/fresh')
  expect(section.inputValue).toBe('written meanwhile')
  await go('/home')
  expect(section.inputValue).toBe('')
})

it('leads back to a conversation that got its id on another page', async () => {
  useHomeStore.getState().selectApp(app)
  const created = deferred<ConversationSession>()
  vi.spyOn(conversationAPI, 'createConversation').mockReturnValue(
    created.promise,
  )
  const answer = openStream()
  vi.spyOn(conversationAPI, 'completion').mockResolvedValue(answer.response)
  await open('/home')
  await type('first')
  await send()
  await go('/knowledge')
  await settled(() =>
    created.resolve({ id: 'fresh', messages: [], reference: [] }),
  )
  await settled(() => answer.push(delta('half')))
  expect(place()).toBe('/knowledge')
  // The Home entry of the navigation, and Back, both find it.
  expect(useHomeActivity.getState().place).toBe('/home/app/fresh')
  await go(-1)
  expect(place()).toBe('/home/app/fresh')
  expect(contents()).toEqual(['first', 'half'])
  expect(detail).not.toHaveBeenCalled()
})

it('starts anew at the entry a conversation was asked in and left for its own', async () => {
  useHomeStore.getState().selectApp(app)
  const created = deferred<ConversationSession>()
  vi.spyOn(conversationAPI, 'createConversation').mockReturnValue(
    created.promise,
  )
  vi.spyOn(conversationAPI, 'completion').mockResolvedValue(
    openStream().response,
  )
  await open('/home')
  await type('first')
  await send()
  const { threadId } = section
  await go('/knowledge')
  await settled(() =>
    created.resolve({ id: 'fresh', messages: [], reference: [] }),
  )
  await go('/home/app/fresh')
  expect(section.threadId).toBe(threadId)

  await go(-2)
  expect(place()).toBe('/home')
  expect(view).toBe('welcome')
  // What is asked here next must not share its place on screen with `fresh`.
  expect(currentHomeSession().state.getState().threadId).not.toBe(threadId)
})

it('brings back a model conversation of this visit with Back', async () => {
  const answers = openAnswers(streamMCPAgentChat)
  await open('/home')
  await type('one')
  await send()
  answers[0].write('re: one')
  await answers[0].complete()
  await go('/home/app/saved')
  expect(contents()).toEqual(['asked in saved'])

  await go(-1)
  expect(contents()).toEqual(['one', 're: one'])
  expect(section.localThreads).toEqual([])
  // A new one is asked for once; Forward finds the saved conversation.
  await go(1)
  await go('/home', { newChat: true })
  expect(view).toBe('welcome')
  await settled(() => section.onOpenLocalThread!(section.localThreads![0].id))
  expect(contents()).toEqual(['one', 're: one'])
  await go(-1)
  expect(view).toBe('welcome')
  expect(contents()).toEqual([])
})

it('shows what a conversation has become while Home was away', async () => {
  // It went on in Explore. Asking again would send the shown turns as all
  // there are, and the service would forget the others.
  const more = {
    ...saved('one'),
    messages: [
      ...saved('one').messages!,
      { id: 'later', role: 'user', content: 'asked in Explore' },
    ],
  } as ConversationSession
  await open('/home/app/one')
  await type('unsent')
  await go('/knowledge')
  const read = deferred<ConversationSession>()
  detail.mockReturnValue(read.promise)
  await go(-1)
  // Nothing blinks: what was there stays until the answer is in.
  expect(section.isLoadingHistory).toBe(false)
  expect(contents()).toEqual(['asked in one'])
  await settled(() => read.resolve(more))
  expect(contents()).toEqual(['asked in one', 'asked in Explore'])
  expect(section.inputValue).toBe('unsent')

  await go('/knowledge')
  detail.mockRejectedValue(new Error('offline'))
  await go(-1)
  expect(contents()).toEqual(['asked in one', 'asked in Explore'])
  await go('/knowledge')
  detail.mockRejectedValue(missing())
  await go(-1)
  expect(host.querySelector('h1')?.textContent).toBe(
    'This conversation can’t be opened',
  )
})

it('leaves alone what is asked before the conversation has been read again', async () => {
  await open('/home/app/one')
  await go('/knowledge')
  const read = deferred<ConversationSession>()
  detail.mockReturnValue(read.promise)
  await go(-1)
  const answer = openStream()
  vi.spyOn(conversationAPI, 'completion').mockResolvedValue(answer.response)
  await type('next')
  await send()
  await settled(() => read.resolve({ ...saved('one'), messages: [] }))
  expect(contents().slice(0, 2)).toEqual(['asked in one', 'next'])
  await settled(() => answer.push(done))
})

it.each([
  ['deleted', '/home/app/gone'],
  ['of an app without a conversation', '/home/app'],
  ['made up', '/home/app/not%20an%20id'],
])('says once that a conversation cannot be opened: %s', async (_, entry) => {
  detail.mockRejectedValue(missing())
  await open(entry)
  expect(host.querySelectorAll('[role="alert"]')).toHaveLength(1)
  expect(host.querySelector('h1')?.textContent).toBe(
    'This conversation can’t be opened',
  )
  expect(toast.error).not.toHaveBeenCalled()
  // Nobody is led back to it.
  expect(useHomeActivity.getState().place).toBe('/home')
  expect(button('Retry')).toBeUndefined()

  await settled(() => button('New chat').click())
  expect(place()).toBe('/home')
  expect(view).toBe('welcome')
  expect(host.querySelector('[role="alert"]')).toBeNull()
})

it('asks for a conversation again that did not load', async () => {
  detail.mockRejectedValueOnce(new Error('offline'))
  await open('/home/app/one')
  expect(host.querySelector('h1')?.textContent).toBe(
    'The conversation didn’t load',
  )
  expect(useHomeActivity.getState().place).toBe('/home/app/one')
  await settled(() => button('Retry').click())
  expect(host.querySelector('[role="alert"]')).toBeNull()
  expect(contents()).toEqual(['asked in one'])
})

it('shows another account nothing of the conversation at the same address', async () => {
  await open('/home/app/one')
  await type('private draft')
  detail.mockRejectedValue(new APIError(200, '109', 'No authorization.'))
  await settled(() =>
    useAuthStore.setState({ user: person('b'), token: 'token-b' }),
  )
  expect(place()).toBe('/home/app/one')
  expect(host.querySelector('h1')?.textContent).toBe(
    'This conversation can’t be opened',
  )
  expect(contents()).toEqual([])
  // Nor does the frame name the app it belonged to.
  expect(useHomeActivity.getState()).toMatchObject({
    place: '/home',
    app: undefined,
  })
  expect(host.textContent).not.toMatch(/asked|private/)
  await settled(() => button('New chat').click())
  expect(section.inputValue).toBe('')

  // The first account finds the conversation again, but not the draft.
  detail.mockImplementation(async (_app, id) => saved(id))
  await settled(() =>
    useAuthStore.setState({ user: person('a'), token: 'token-a' }),
  )
  await go('/home/app/one')
  expect(contents()).toEqual(['asked in one'])
  expect(section.inputValue).toBe('')
})
