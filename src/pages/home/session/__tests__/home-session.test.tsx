import { act } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { conversationAPI, type ConversationSession } from '@/api/conversation'
import {
  rememberHomePlace,
  useHomeActivity,
} from '@/lib/chat-runs/home-activity'
import { toast } from '@/lib/toast'
import { setProductLanguage } from '@/locales/i18n'
import { useAuthStore } from '@/stores/auth'
import { useHomeStore } from '@/stores/home'
import type { DialogApp } from '@/types/api'
import { streamMCPAgentChat } from '../../utils/mcp-agent-stream'
import { currentHomeSession, resetHomeSession } from '../home-session'
import { createHomeVisit, openAnswers, person, settled } from './home-visit'

// The conversation belongs to the visit: it outlives the page and dies with
// the identity, whether or not Home is on screen at that moment.

vi.mock('../../utils/mcp-agent-stream', () => ({
  streamMCPAgentChat: vi.fn(),
}))

const app = { id: 'dialog-1', name: 'App' } as DialogApp
const activity = () => useHomeActivity.getState().activity
const place = () => useHomeActivity.getState().place
/** Whether the browser would ask before it closes the tab. */
const asksBeforeClosing = () => {
  const event = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(event)
  return event.defaultPrevented
}
let home: ReturnType<typeof createHomeVisit>
let answers: ReturnType<typeof openAnswers>
const ask = (question: string) => settled(() => home.chat.sendMessage(question))

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  await setProductLanguage('en-US')
  vi.mocked(streamMCPAgentChat).mockReset()
  answers = openAnswers(streamMCPAgentChat)
  for (const tone of ['error', 'warning', 'info'] as const)
    vi.spyOn(toast, tone).mockImplementation(() => 1)
  useHomeStore.getState().reset()
  useAuthStore.setState({ user: person('a'), token: 'token-a' })
  resetHomeSession()
  home = createHomeVisit()
  await home.open()
})

afterEach(async () => {
  await home.leave()
  resetHomeSession()
  useAuthStore.setState({ user: null, token: null })
  delete document.documentElement.dataset.clientRuntime
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('finishes an answer while another page is open and marks it until it is seen', async () => {
  await ask('question')
  answers[0].write('first half, ')
  expect(activity()).toBe('running')

  await home.leave()
  expect(answers[0].signal.aborted).toBe(false)
  answers[0].write('first half, second half')
  await answers[0].complete()
  expect(activity()).toBe('ready')

  await home.open()
  expect(home.contents()).toEqual(['question', 'first half, second half'])
  expect(home.chat.isStreaming).toBe(false)
  expect(activity()).toBeNull()
})

it('leaves no mark for an answer that ends in front of the reader', async () => {
  await ask('question')
  await answers[0].complete()
  expect(activity()).toBeNull()
})

it('says so in the navigation, not in a toast, when an answer breaks off elsewhere', async () => {
  await ask('question')
  answers[0].write('partial')
  await home.leave()
  await answers[0].breakOff()
  expect(activity()).toBe('interrupted')
  expect(toast.warning).not.toHaveBeenCalled()

  await home.open()
  expect(home.chat.transcript.getMessages().at(-1)).toMatchObject({
    content: 'partial',
    status: { kind: 'unconfirmed', partial: true },
  })
})

it('never brings a conversation back after A, B, A while Home is not on screen', async () => {
  await ask('private question')
  await act(async () => home.chat.startNewChat())
  await ask('second question')
  answers[1].write('private answer')
  await act(async () => home.chat.queue.add('private next'))
  const old = currentHomeSession()
  await home.leave()

  useAuthStore.setState({ user: person('b'), token: 'token-b' })
  expect(answers[1].signal.aborted).toBe(true)
  expect(activity()).toBeNull()
  expect(old.transcript.getMessages()).toEqual([])
  expect(old.state.getState().threads).toEqual([])
  expect(old.queue.state.getState().items).toEqual([])

  useAuthStore.setState({ user: person('a'), token: 'token-a' })
  await home.open()
  expect(home.contents()).toEqual([])
  expect(home.chat.localThreads).toEqual([])
  expect(home.chat.queue.items).toEqual([])
  expect(activity()).toBeNull()
})

it('forgets the open conversation with the identity, but not with a new token', async () => {
  const detail = vi
    .spyOn(conversationAPI, 'getConversationDetail')
    .mockResolvedValue({
      id: 'conversation-1',
      messages: [{ id: 'q', role: 'user', content: 'saved question' }],
      reference: [],
    } as ConversationSession)
  rememberHomePlace('/home/dialog-1/conversation-1')
  const selected = {
    selectedApp: app,
    selectedConversationId: 'conversation-1',
  }
  await home.open(selected)
  expect(home.contents()).toEqual(['saved question'])
  await home.leave()

  useAuthStore.setState({ token: 'token-a-renewed' })
  expect(place()).toBe('/home/dialog-1/conversation-1')
  await home.open(selected)
  expect(home.contents()).toEqual(['saved question'])
  expect(detail).toHaveBeenCalledTimes(2)
  await home.leave()

  useAuthStore.setState({ user: person('b'), token: 'token-b' })
  expect(place()).toBe('/home')
})

it('keeps unsent drafts for the same person only', async () => {
  const draft = () => currentHomeSession().state.getState().drafts.new?.text
  currentHomeSession().state.setState({ drafts: { new: { text: 'unsent' } } })
  await home.leave()
  expect(draft()).toBe('unsent')
  useAuthStore.setState({ token: 'token-a-renewed' })
  expect(draft()).toBe('unsent')
  useAuthStore.setState({ user: person('b'), token: 'token-b' })
  useAuthStore.setState({ user: person('a'), token: 'token-a' })
  expect(draft()).toBeUndefined()
})

it('stores nothing of the conversation in the browser', async () => {
  const setItem = vi.spyOn(Storage.prototype, 'setItem')
  await ask('private question')
  answers[0].write('private answer')
  await act(async () => home.chat.queue.add('private next'))
  await home.leave()
  expect(JSON.stringify(setItem.mock.calls)).not.toContain('private')
})

it('asks before the tab closes only while something would be lost', async () => {
  expect(asksBeforeClosing()).toBe(false)
  await ask('question')
  expect(asksBeforeClosing()).toBe(true)
  await home.leave()
  expect(asksBeforeClosing()).toBe(true)
  await answers[0].complete()
  // The service does not keep a model conversation.
  expect(asksBeforeClosing()).toBe(true)

  await home.open()
  await act(async () => home.chat.startNewChat())
  expect(home.contents()).toEqual([])
  expect(asksBeforeClosing()).toBe(true)

  useAuthStore.setState({ user: null, token: null })
  expect(asksBeforeClosing()).toBe(false)
})

it('does not ask for a conversation the service keeps', async () => {
  vi.spyOn(conversationAPI, 'getConversationDetail').mockResolvedValue({
    id: 'conversation-1',
    messages: [{ id: 'q', role: 'user', content: 'saved question' }],
    reference: [],
  } as ConversationSession)
  await home.open({
    selectedApp: app,
    selectedConversationId: 'conversation-1',
  })
  expect(home.contents()).toEqual(['saved question'])
  expect(asksBeforeClosing()).toBe(false)
})

it('never blocks the desktop window, which has no dialog for it', async () => {
  await ask('question')
  document.documentElement.dataset.clientRuntime = 'desktop'
  expect(asksBeforeClosing()).toBe(false)
})
