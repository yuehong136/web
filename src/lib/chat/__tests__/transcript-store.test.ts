import assert from 'node:assert/strict'
import test, { afterEach, beforeEach, mock } from 'node:test'
import { createTranscriptStore, stableSelector } from '../transcript-store'

interface Message {
  id: string
  content: string
}

const question: Message = { id: 'q1', content: 'question' }
const answer: Message = { id: 'a1', content: '' }

let frames: (FrameRequestCallback | null)[] = []
const runFrame = () => {
  const pending = frames
  frames = []
  pending.forEach((callback) => callback?.(0))
}
const globals = globalThis as unknown as Record<string, unknown>

beforeEach(() => {
  frames = []
  globals.requestAnimationFrame = (callback: FrameRequestCallback) =>
    frames.push(callback)
  globals.cancelAnimationFrame = (id: number) => {
    frames[id - 1] = null
  }
  mock.timers.enable({ apis: ['setTimeout'] })
})

afterEach(() => {
  mock.timers.reset()
  delete globals.requestAnimationFrame
  delete globals.cancelAnimationFrame
})

const grow = (content: string) => (previous: Message[]) =>
  previous.map((message) =>
    message.id === answer.id ? { ...message, content } : message,
  )

test('an immediate write is shown at once and keeps what did not change', () => {
  const transcript = createTranscriptStore<Message>()
  let notified = 0
  transcript.shown.subscribe(() => notified++)

  transcript.setMessages([question, answer])
  const first = transcript.shown.getState()
  assert.equal(notified, 1)
  assert.deepEqual(first.ids, ['q1', 'a1'])
  assert.equal(first.byId.get('q1'), question)

  transcript.setMessages(grow('Hello'))
  const second = transcript.shown.getState()
  assert.equal(notified, 2)
  // Same sequence of ids: the list has nothing to render.
  assert.equal(second.ids, first.ids)
  // The untouched message is the same object: its row is skipped.
  assert.equal(second.byId.get('q1'), question)
  assert.equal(second.byId.get('a1')?.content, 'Hello')

  transcript.setMessages((previous) => previous)
  assert.equal(notified, 2)
})

test('deferred writes are kept at once and shown once with the next frame', () => {
  const transcript = createTranscriptStore<Message>([question, answer])
  let notified = 0
  transcript.shown.subscribe(() => notified++)

  transcript.setMessages(grow('He'), { defer: true })
  transcript.setMessages(grow('Hello'), { defer: true })
  transcript.setMessages(grow('Hello world'), { defer: true })
  // Senders and settle logic read the latest text without waiting for a frame.
  assert.equal(transcript.getMessages()[1].content, 'Hello world')
  assert.equal(transcript.shown.getState().byId.get('a1')?.content, '')
  assert.equal(notified, 0)

  runFrame()
  assert.equal(
    transcript.shown.getState().byId.get('a1')?.content,
    'Hello world',
  )
  assert.equal(notified, 1)

  // The fallback timer of that frame was cancelled with it.
  mock.timers.tick(1000)
  assert.equal(notified, 1)
})

test('an immediate write also shows what was waiting for a frame', () => {
  const transcript = createTranscriptStore<Message>([question, answer])
  let notified = 0
  transcript.shown.subscribe(() => notified++)

  transcript.setMessages(grow('partial'), { defer: true })
  transcript.setMessages((previous) => [
    ...previous,
    { id: 'q2', content: 'next' },
  ])
  const state = transcript.shown.getState()
  assert.deepEqual(state.ids, ['q1', 'a1', 'q2'])
  assert.equal(state.byId.get('a1')?.content, 'partial')
  assert.equal(notified, 1)

  runFrame()
  assert.equal(notified, 1)
})

test('without animation frames a deferred write is shown by the timer', () => {
  const transcript = createTranscriptStore<Message>([question, answer])
  transcript.setMessages(grow('hidden tab'), { defer: true })
  assert.equal(transcript.shown.getState().byId.get('a1')?.content, '')
  // A hidden tab never runs the frame.
  mock.timers.tick(120)
  assert.equal(
    transcript.shown.getState().byId.get('a1')?.content,
    'hidden tab',
  )
})

test('dispose drops the pending notification but keeps the store usable', () => {
  const transcript = createTranscriptStore<Message>([question, answer])
  let notified = 0
  transcript.shown.subscribe(() => notified++)

  transcript.setMessages(grow('late'), { defer: true })
  transcript.dispose()
  runFrame()
  mock.timers.tick(1000)
  assert.equal(notified, 0)

  transcript.setMessages(grow('later'), { defer: true })
  runFrame()
  assert.equal(transcript.shown.getState().byId.get('a1')?.content, 'later')
})

test('a stable selector returns its previous value while it is equal', () => {
  const turns = stableSelector(
    (messages: Message[]) =>
      messages.filter((message) => message.id.startsWith('q')),
    (previous, next) =>
      previous.length === next.length &&
      previous.every((message, index) => message === next[index]),
  )
  const first = turns([question, answer])
  assert.equal(turns([question, { ...answer, content: 'grown' }]), first)
  const second = turns([question, answer, { id: 'q2', content: 'next' }])
  assert.notEqual(second, first)
  assert.equal(second.length, 2)
})

test('a surface can name its rows when messages have no id of their own', () => {
  interface Stored {
    role: 'user' | 'assistant'
    id?: string
    content: string
  }
  const stored: Stored[] = [
    { role: 'user', id: 'turn-1', content: 'question' },
    // The server gives the question and the answer of a turn the same id.
    { role: 'assistant', id: 'turn-1', content: 'answer' },
    { role: 'assistant', content: 'no id' },
  ]
  const transcript = createTranscriptStore(
    stored,
    (message, index) => `${message.role}_${message.id || index}`,
  )
  const first = transcript.shown.getState()
  assert.deepEqual(first.ids, [
    'user_turn-1',
    'assistant_turn-1',
    'assistant_2',
  ])
  assert.equal(first.byId.get('assistant_turn-1'), stored[1])

  transcript.setMessages((previous) =>
    previous.map((message, index) =>
      index === 2 ? { ...message, content: 'grown' } : message,
    ),
  )
  const second = transcript.shown.getState()
  assert.equal(second.ids, first.ids)
  assert.equal(second.byId.get('assistant_2')?.content, 'grown')
  assert.equal(second.byId.get('user_turn-1'), stored[0])
})
