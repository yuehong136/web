import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { conversationAPI, type ConversationSession } from '@/api/conversation'
import { dialogAPI } from '@/api/dialog'
import { useHomeActivity } from '@/lib/chat-runs/home-activity'
import { toast } from '@/lib/toast'
import { setProductLanguage } from '@/locales/i18n'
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
import { person, settled } from '../session/__tests__/home-visit'
import { createHomeRouter, HomeApp } from './home-router'

// The service keeps a turn once its answer is complete. What was asked and did
// not get that far is only here, and has to be found again on return.

type Section = Parameters<typeof ChatSection>[0]
let section: Section
const surface = vi.hoisted(() => ({ show: (_props: unknown): null => null }))

vi.mock('@/lib/idle', () => ({ whenSettled: () => () => undefined }))
vi.mock('../hooks/use-starting-model', () => ({
  useStartingModel: () => undefined,
}))
vi.mock('../components/WelcomeSection', () => ({
  WelcomeSection: (props: unknown) => surface.show(props),
}))
vi.mock('../components/ChatSection', () => ({
  ChatSection: (props: unknown) => surface.show(props),
}))
surface.show = (props) => {
  section = props as Section
  return null
}

const app = { id: 'app', name: 'App', status: '1' } as DialogApp
const detail = vi.spyOn(conversationAPI, 'getConversationDetail')

let host: HTMLDivElement
let root: Root
let router: ReturnType<typeof createHomeRouter>
const place = () => router.state.location.pathname
const open = (entry: string) => {
  router = createHomeRouter(entry)
  root = createRoot(host)
  return settled(() => root.render(<HomeApp router={router} />))
}
const go = (to: string | number) =>
  settled(() =>
    typeof to === 'number' ? router.navigate(to) : router.navigate(to),
  )
const type = (text: string) => settled(() => section.onInputChange(text))
const send = () => settled(() => section.onSend())

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  await setProductLanguage('en-US')
  detail.mockReset()
  vi.spyOn(dialogAPI, 'list').mockResolvedValue({ dialogs: [app], total: 1 })
  for (const tone of ['error', 'warning', 'info'] as const)
    vi.spyOn(toast, tone).mockReturnValue(1)
  useHomeStore.getState().reset()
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

/** A turn as the service stores it: only once its answer is complete. */
const stored = (id: string, question: string, answer: string) => [
  { id, role: 'user', content: question },
  { id, role: 'assistant', content: answer, created_at: 1 },
]
const keeps = (...turns: ReturnType<typeof stored>[]) =>
  detail.mockImplementation(
    async (_app, id) =>
      ({ id, messages: turns.flat(), reference: [] }) as ConversationSession,
  )
/** The thread as it is read: an answer that is not complete says how it ended. */
const thread = () =>
  currentHomeSession()
    .transcript.getMessages()
    .map(({ content, status }) =>
      status ? `${content} (${status.kind})` : content,
    )
const ask = async (question: string) => {
  const answer = openStream()
  vi.spyOn(conversationAPI, 'completion').mockResolvedValue(answer.response)
  await type(question)
  await send()
  return {
    say: (text: string) => settled(() => answer.push(delta(text))),
    complete: () => settled(() => answer.push(done)),
    breakOff: () => settled(() => answer.close()),
  }
}
const stop = () => settled(() => section.onStop())
const leaveAndReturn = async (elsewhere: string) => {
  await go(elsewhere)
  expect(place()).toBe(elsewhere)
  await go(-1)
}

it.each(['/knowledge', '/home/app/two'])(
  'still shows a stopped question and its part of an answer after a look at %s',
  async (elsewhere) => {
    const first = stored('q1', 'first', 're: first')
    keeps(first)
    await open('/home/app/one')
    await (await ask('second')).say('half')
    await stop()
    const left = ['first', 're: first', 'second', 'half (stopped)']
    expect(thread()).toEqual(left)
    await leaveAndReturn(elsewhere)
    expect(thread()).toEqual(left)

    // It stays in its place when the conversation goes on, and is there once.
    const third = await ask('third')
    await third.say('re: third')
    await third.complete()
    const { id } = currentHomeSession().transcript.getMessages()[4]
    keeps(first, stored(id, 'third', 're: third'))
    await leaveAndReturn(elsewhere)
    await leaveAndReturn(elsewhere)
    expect(thread()).toEqual([...left, 'third', 're: third'])
  },
)

it('keeps what broke off or failed while Home was away', async () => {
  const first = stored('q1', 'first', 're: first')
  keeps(first)
  await open('/home/app/one')
  const second = await ask('second')
  await go('/knowledge')
  await second.say('half')
  await second.breakOff()
  expect(useHomeActivity.getState().activity).toBe('interrupted')
  await go(-1)
  const left = ['first', 're: first', 'second', 'half (unconfirmed)']
  expect(thread()).toEqual(left)

  vi.spyOn(conversationAPI, 'completion').mockRejectedValue(new Error('down'))
  await type('third')
  await send()
  await leaveAndReturn('/knowledge')
  expect(thread()).toEqual([...left, 'third', ' (failed)'])
})

it('shows the complete answer of a broken-off question the service did store', async () => {
  keeps()
  await open('/home/app/one')
  const answer = await ask('first')
  await answer.say('half')
  await answer.breakOff()
  const { id } = currentHomeSession().transcript.getMessages()[0]
  keeps(stored(id, 'first', 'half and the rest'))
  await leaveAndReturn('/knowledge')
  expect(thread()).toEqual(['first', 'half and the rest'])

  // Asked again all the same: the stored turn has another id by then.
  const again = [stored('stored', 'second', 're: second')]
  const second = await ask('second')
  await second.say('half')
  await stop()
  keeps(stored(id, 'first', 'half and the rest'), ...again)
  await leaveAndReturn('/knowledge')
  expect(thread()).toEqual([
    'first',
    'half and the rest',
    'second',
    're: second',
  ])
})

it('keeps an edited question in place of the old one, until its answer is stored', async () => {
  const first = stored('q1', 'first', 're: first')
  const old = stored('q2', 'second', 're: second')
  keeps(first, old)
  await open('/home/app/one')
  const answer = openStream()
  vi.spyOn(conversationAPI, 'completion').mockResolvedValue(answer.response)
  const { id: answerId } = currentHomeSession().transcript.getMessages()[3]
  await settled(() => section.onRetry!(answerId, 'better'))
  await settled(() => answer.push(delta('half')))
  await settled(() => answer.close())
  const left = ['first', 're: first', 'better', 'half (unconfirmed)']
  await leaveAndReturn('/knowledge')
  expect(thread()).toEqual(left)

  const { id } = currentHomeSession().transcript.getMessages()[2]
  keeps(first, stored(id, 'better', 'half and the rest'))
  await leaveAndReturn('/knowledge')
  expect(thread()).toEqual([
    'first',
    're: first',
    'better',
    'half and the rest',
  ])
  // The service has the new history: the next question is only added to it.
  await ask('third')
  expect(
    vi.mocked(conversationAPI.completion).mock.lastCall![0].regenerate,
  ).toBeUndefined()
})

it('keeps the mark on a part of an answer that an edited history took along', async () => {
  keeps()
  await open('/home/app/one')
  await (await ask('first')).say('half')
  await stop()
  const { id } = currentHomeSession().transcript.getMessages()[0]
  // Handed on as it was: the service has no time of its own for it.
  const passedOn = stored(id, 'first', 'half').map(
    ({ created_at: _none, ...message }) => message,
  )
  keeps(
    passedOn as ReturnType<typeof stored>,
    stored('q2', 'elsewhere', 're: elsewhere'),
  )
  await leaveAndReturn('/knowledge')
  expect(thread()).toEqual([
    'first',
    'half (stopped)',
    'elsewhere',
    're: elsewhere',
  ])
})

it('stops an answer with the conversation it is in, and shows it there again', async () => {
  const first = stored('q1', 'first', 're: first')
  keeps(first)
  await open('/home/app/one')
  await (await ask('second')).say('half')
  await leaveAndReturn('/home/app/two')
  expect(thread()).toEqual(['first', 're: first', 'second', 'half (stopped)'])

  // A finished answer that was being written anew is back as it was.
  await go('/home/app/three')
  const messages = currentHomeSession().transcript.getMessages()
  vi.spyOn(conversationAPI, 'completion').mockResolvedValue(
    openStream().response,
  )
  await settled(() => section.onRetry!(messages[1].id))
  await leaveAndReturn('/home/app/two')
  expect(thread()).toEqual(['first', 're: first'])
})

it('hands the question back when its new conversation is left before it exists', async () => {
  useHomeStore.getState().selectApp(app)
  const created = deferred<ConversationSession>()
  vi.spyOn(conversationAPI, 'createConversation').mockReturnValue(
    created.promise,
  )
  await open('/home')
  await type('first')
  await send()
  await go('/home/app/one')
  await settled(() =>
    created.resolve({ id: 'fresh', messages: [], reference: [] }),
  )
  expect(section.inputValue).toBe('')
  await go(-1)
  expect(section.inputValue).toBe('first')
})
