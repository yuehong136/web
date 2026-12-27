import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createTranscriptStore } from '@/lib/chat/transcript-store'
import type { ChatMessage } from '../../types'
import { useHomeRetry } from '../use-home-retry'

const message = (
  id: string,
  role: ChatMessage['role'],
  content: string,
): ChatMessage => ({ id, role, content, timestamp: '' }) as ChatMessage

const thread = [
  message('a0', 'assistant', 'Hello'),
  message('q1', 'user', 'First question'),
  message('a1', 'assistant', 'First answer'),
  message('q2', 'user', 'Second question'),
  message('a2', 'assistant', ''),
]

let root: Root
let host: HTMLDivElement
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.unstubAllGlobals()
})

async function setup(
  send: Parameters<typeof useHomeRetry>[0]['send'],
  messages = thread,
) {
  const shown: ChatMessage[][] = []
  let retry!: ReturnType<typeof useHomeRetry>
  const transcript = createTranscriptStore(messages)
  transcript.shown.subscribe((state) => shown.push(state.messages))
  function Probe() {
    retry = useHomeRetry({ transcript, send })
    return null
  }
  await act(async () => root.render(<Probe />))
  return {
    shown,
    retry: (...args: Parameters<typeof retry>) => retry(...args),
  }
}

it('asks the newest question again in place of its failed answer', async () => {
  const send = vi.fn(() => Promise.resolve())
  const { shown, retry } = await setup(send)

  expect(retry('a2')).toBe(true)
  // The failed pair leaves; the send appends the question and a new answer.
  expect(shown.at(-1)?.map((item) => item.id)).toEqual(['a0', 'q1', 'a1'])
  expect(send).toHaveBeenCalledWith('Second question', [], {
    regenerate: true,
    questionId: 'q2',
  })
})

it('only retries the newest answer and restores the thread when refused', async () => {
  const send = vi.fn((): false => false)
  const { shown, retry } = await setup(send)

  expect(retry('a1')).toBe(false)
  expect(send).not.toHaveBeenCalled()
  expect(retry('a2')).toBe(false)
  expect(shown.at(-1)).toBe(thread)
})

it('keeps a finished answer to return to, unless its question was edited', async () => {
  const send = vi.fn(() => Promise.resolve())
  const answered = [...thread.slice(0, 4), message('a2', 'assistant', 'Done')]
  const { retry } = await setup(send, answered)

  expect(retry('a2')).toBe(true)
  expect(send).toHaveBeenLastCalledWith('Second question', [], {
    regenerate: true,
    questionId: 'q2',
    restore: answered,
  })

  const edit = await setup(send, answered)
  expect(edit.retry('a2', 'Second question, rephrased')).toBe(true)
  expect(edit.shown.at(-1)?.map((item) => item.id)).toEqual(['a0', 'q1', 'a1'])
  expect(send).toHaveBeenLastCalledWith('Second question, rephrased', [], {
    regenerate: true,
    questionId: 'q2',
    edited: true,
  })
})
