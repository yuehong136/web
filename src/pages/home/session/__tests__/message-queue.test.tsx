import { act } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useHomeActivity } from '@/lib/chat-runs/home-activity'
import { toast } from '@/lib/toast'
import { setProductLanguage } from '@/locales/i18n'
import { useAuthStore } from '@/stores/auth'
import { useHomeStore } from '@/stores/home'
import type { DialogApp } from '@/types/api'
import { deferred } from '../../hooks/__tests__/stream-fixtures'
import { streamMCPAgentChat } from '../../utils/mcp-agent-stream'
import { resetHomeSession } from '../home-session'
import { createHomeVisit, openAnswers, person, settled } from './home-visit'

vi.mock('../../utils/mcp-agent-stream', () => ({
  streamMCPAgentChat: vi.fn(),
}))

let home: ReturnType<typeof createHomeVisit>
let answers: ReturnType<typeof openAnswers>
const asked = () => answers.map(({ question }) => question)
const waiting = () => home.chat.queue.items.map(({ text }) => text)
const idOf = (text: string) =>
  home.chat.queue.items.find((item) => item.text === text)!.id
/** Asks the first question and queues the others behind it. */
const ask = async (first: string, ...next: string[]) => {
  await settled(() => home.chat.sendMessage(first))
  await act(async () => next.forEach((text) => home.chat.queue.add(text)))
}

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  await setProductLanguage('en-US')
  vi.mocked(streamMCPAgentChat).mockReset()
  answers = openAnswers(streamMCPAgentChat)
  vi.spyOn(toast, 'warning').mockImplementation(() => 1)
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
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('sends queued messages one by one, each after a completed answer', async () => {
  await ask('one', 'two', 'three')
  expect(asked()).toEqual(['one'])
  answers[0].write('re: one')
  await answers[0].complete()

  expect(asked()).toEqual(['one', 'two'])
  expect(answers[1].history).toEqual(['one', 're: one'])
  expect(waiting()).toEqual(['three'])
  await answers[1].complete()
  expect(asked()).toEqual(['one', 'two', 'three'])
  expect(waiting()).toEqual([])
  await answers[2].complete()
  expect(answers).toHaveLength(3)
  expect(home.chat.isSendPending).toBe(false)
})

it.each([
  ['a manual stop', () => settled(() => home.chat.stopStreaming())],
  ['a failure', () => answers[0].breakOff()],
])('waits for the reader after %s', async (_, end) => {
  await ask('one', 'two')
  await end()
  expect(asked()).toEqual(['one'])
  expect(home.chat.queue).toMatchObject({ paused: true })
  expect(waiting()).toEqual(['two'])

  await settled(() => home.chat.queue.resume())
  expect(asked()).toEqual(['one', 'two'])
  expect(home.chat.queue).toMatchObject({ paused: false, items: [] })
})

it('stays on hold while the reader asks something else first', async () => {
  await ask('one', 'two')
  await settled(() => home.chat.stopStreaming())
  await settled(() => home.chat.sendMessage('something else'))
  await answers[1].complete()
  expect(asked()).toEqual(['one', 'something else'])
  expect(home.chat.queue.paused).toBe(true)
})

it('stops the running answer to send a chosen message at once', async () => {
  await ask('one', 'two', 'three')
  answers[0].write('partial')
  await settled(() => home.chat.queue.sendNow(idOf('three')))

  expect(answers[0].signal.aborted).toBe(true)
  expect(asked()).toEqual(['one', 'three'])
  expect(home.contents()).toEqual(['one', 'partial', 'three', ''])
  // The rest follows once that answer is complete.
  expect(home.chat.queue.paused).toBe(false)
  await answers[1].complete()
  expect(asked()).toEqual(['one', 'three', 'two'])
})

it('stays on hold when continued while an image is being made', async () => {
  await ask('one', 'two')
  await settled(() => home.chat.stopStreaming())
  const image = deferred<undefined>()
  await settled(() => home.chat.sendImage('a cat', () => image.promise))
  await settled(() => home.chat.queue.resume())
  await settled(() => home.chat.queue.sendNow(idOf('two')))
  expect(home.chat.queue.paused).toBe(true)
  expect(waiting()).toEqual(['two'])

  await settled(() => image.resolve(undefined))
  await settled(() => home.chat.queue.resume())
  expect(asked()).toEqual(['one', 'two'])
})

it('hands a message back for editing and forgets a removed one', async () => {
  await ask('one', 'two', 'three')
  let text: string | undefined
  await act(async () => {
    text = home.chat.queue.take(idOf('two'))?.text
  })
  expect(text).toBe('two')
  expect(waiting()).toEqual(['three'])
  await answers[0].complete()
  expect(asked()).toEqual(['one', 'three'])
})

it('is not on hold any more once it has been emptied', async () => {
  await ask('one', 'two')
  await settled(() => home.chat.stopStreaming())
  await act(async () => home.chat.queue.take(idOf('two')))
  await settled(() => home.chat.sendMessage('three'))
  await act(async () => home.chat.queue.add('four'))
  await answers[1].complete()
  expect(asked()).toEqual(['one', 'three', 'four'])
})

it('goes on while another page is open and reports only the last answer', async () => {
  await ask('one', 'two')
  await home.leave()
  await answers[0].complete()
  expect(asked()).toEqual(['one', 'two'])
  expect(useHomeActivity.getState().activity).toBe('running')
  await answers[1].complete()
  expect(useHomeActivity.getState().activity).toBe('ready')
})

it('ends with the conversation, the app and the identity it was written for', async () => {
  await ask('one', 'two')
  await settled(() => home.chat.startNewChat())
  expect(waiting()).toEqual([])

  await ask('three', 'four')
  await home.open({ selectedApp: { id: 'app', name: 'App' } as DialogApp })
  expect(waiting()).toEqual([])
  await home.open({ selectedApp: null })

  await ask('five', 'six')
  await settled(() =>
    useAuthStore.setState({ user: person('b'), token: 'token-b' }),
  )
  await home.open({ identity: 'b:tenant-b' })
  expect(waiting()).toEqual([])
  expect(asked()).toEqual(['one', 'three', 'five'])
})
