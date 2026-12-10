import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createRuntimeTranscript } from '../runtime-transcript'
import type { RuntimeMessage } from '../types'

const question: RuntimeMessage = { id: 'q', role: 'user', content: 'Why?' }
const waiting: RuntimeMessage = {
  id: 'a',
  role: 'assistant',
  content: 'Done',
  answerCompleted: true,
  separateInputPrompt: true,
  tips: 'Continue?',
  awaitingInputs: [{ key: 'ok', type: 'boolean' }] as never,
}

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

it('shows an answer that then asks for input as two rows and keeps them between writes', () => {
  const transcript = createRuntimeTranscript([question, waiting])
  const before = transcript.rows.shown.getState()
  expect(before.messages.map((row) => row.id)).toEqual([
    'q',
    'a',
    '["agent-input-prompt","a"]',
  ])
  expect(before.messages[1].awaitingInputs).toBeUndefined()
  expect(before.messages[2].awaitingInputs).toHaveLength(1)

  transcript.setMessages((messages) => [
    ...messages,
    { id: 'q2', role: 'user', content: 'Next' },
  ])
  const after = transcript.rows.shown.getState()
  // The untouched rows are the same objects, so their rows do not render.
  expect(after.messages.slice(0, 3)).toEqual(before.messages)
  after.messages
    .slice(0, 3)
    .forEach((row, index) => expect(row).toBe(before.messages[index]))
  expect(transcript.getMessages()).toHaveLength(3)
})

it('names rows by role and id, so a question and its answer can share a server id', () => {
  const transcript = createRuntimeTranscript([
    { id: 'turn', role: 'user', content: 'Q' },
    { id: 'turn', role: 'assistant', content: 'A' },
  ])
  expect(transcript.rows.shown.getState().ids).toEqual([
    'user_turn',
    'assistant_turn',
  ])
})

it('draws streamed text with the next frame and an outcome at once', () => {
  const transcript = createRuntimeTranscript([
    { id: 'a', role: 'assistant', content: '', isStreaming: true },
  ])
  const shown = () => transcript.rows.shown.getState().messages[0]

  transcript.updateMessage('a', (row) => ({ ...row, content: 'Hel' }), {
    defer: true,
  })
  transcript.updateMessage('a', (row) => ({ ...row, content: 'Hello' }), {
    defer: true,
  })
  expect(shown().content).toBe('')
  expect(transcript.getMessages()[0].content).toBe('Hello')
  vi.advanceTimersByTime(200)
  expect(shown().content).toBe('Hello')

  transcript.updateMessage('a', (row) => ({ ...row, content: 'Hello!' }), {
    defer: true,
  })
  transcript.updateMessage('a', (row) => ({ ...row, isStreaming: false }))
  expect(shown()).toMatchObject({ content: 'Hello!', isStreaming: false })
})

it('ignores a write to a message that is no longer there', () => {
  const transcript = createRuntimeTranscript([question])
  const before = transcript.getMessages()
  transcript.updateMessage('gone', (row) => ({ ...row, content: 'late' }))
  expect(transcript.getMessages()).toBe(before)
})
