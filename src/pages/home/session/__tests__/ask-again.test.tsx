import { act } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { conversationAPI, type ConversationSession } from '@/api/conversation'
import { toast } from '@/lib/toast'
import { setProductLanguage } from '@/locales/i18n'
import type { DialogApp } from '@/types/api'
import { delta, done, sse } from '../../hooks/__tests__/stream-fixtures'
import { streamMCPAgentChat } from '../../utils/mcp-agent-stream'
import { resetHomeSession } from '../home-session'
import { createHomeVisit, openAnswers, settled } from './home-visit'

// The newest answer can be asked for again, and the newest question edited.
// A finished answer is only replaced by another finished one.

vi.mock('../../utils/mcp-agent-stream', () => ({
  streamMCPAgentChat: vi.fn(),
}))

let home: ReturnType<typeof createHomeVisit>
let answers: ReturnType<typeof openAnswers>
const lastId = () => home.chat.transcript.getMessages().at(-1)!.id
const askAgain = (edited?: string) =>
  settled(() => home.chat.retryAnswer(lastId(), edited))
const answered = async (question: string, answer: string) => {
  await settled(() => home.chat.sendMessage(question))
  answers.at(-1)!.write(answer)
  await answers.at(-1)!.complete()
}

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  await setProductLanguage('en-US')
  vi.mocked(streamMCPAgentChat).mockReset()
  answers = openAnswers(streamMCPAgentChat)
  for (const tone of ['error', 'warning', 'info'] as const)
    vi.spyOn(toast, tone).mockImplementation(() => 1)
  home = createHomeVisit()
  await home.open()
})

afterEach(async () => {
  await home.leave()
  resetHomeSession()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('replaces the newest answer with a new one to the same question', async () => {
  await answered('one', 're: one')
  await answered('two', 're: two')
  const pair = home.chat.transcript.getMessages().slice(-2)
  await askAgain()
  const retried = home.chat.transcript.getMessages().slice(-2)
  expect(retried[0].id).toBe(pair[0].id)
  expect(retried[1].id).not.toBe(pair[1].id)
  expect(answers[2]).toMatchObject({
    question: 'two',
    history: ['one', 're: one'],
  })
  answers[2].write('re: two, again')
  await answers[2].complete()
  expect(home.contents()).toEqual(['one', 're: one', 'two', 're: two, again'])
})

it.each([
  ['is stopped', () => settled(() => home.chat.stopStreaming()), 'info'],
  ['breaks off', () => answers[1].breakOff(), 'warning'],
  ['makes way for a new chat', null, null],
] as const)(
  'brings the old answer back when the new one %s',
  async (_, end, tone) => {
    await answered('one', 're: one')
    const before = home.chat.transcript.getMessages()
    await askAgain()
    answers[1].write('half of a new')
    if (end) await end()
    else {
      await act(async () => home.chat.startNewChat())
      await act(async () =>
        home.chat.openLocalThread(home.chat.localThreads[0].id),
      )
    }
    expect(home.chat.transcript.getMessages()).toEqual(before)
    if (tone) expect(toast[tone]).toHaveBeenCalledOnce()
  },
)

it('sends an edited question with the history before it and keeps it if it fails', async () => {
  await answered('one', 're: one')
  await answered('two', 're: two')
  await askAgain('two, but shorter')
  expect(answers[2]).toMatchObject({
    question: 'two, but shorter',
    history: ['one', 're: one'],
  })
  await answers[2].breakOff()
  expect(home.contents()).toEqual(['one', 're: one', 'two, but shorter', ''])
  expect(home.chat.transcript.getMessages().at(-1)?.status?.kind).toBe(
    'unconfirmed',
  )
})

it('leaves a question without any answer out of what the model reads', async () => {
  await answered('one', 're: one')
  await settled(() => home.chat.sendMessage('two'))
  await answers[1].breakOff()
  await answered('three', 're: three')
  expect(answers[2].history).toEqual(['one', 're: one'])
  expect(home.contents()).toEqual([
    'one',
    're: one',
    'two',
    '',
    'three',
    're: three',
  ])
})

it('has the app follow the edited branch until the service holds it too', async () => {
  vi.spyOn(conversationAPI, 'getConversationDetail').mockResolvedValue({
    id: 'conversation-1',
    messages: [
      { id: 'q1', role: 'user', content: 'one' },
      { id: 'q1', role: 'assistant', content: 're: one' },
    ],
    reference: [],
  } as ConversationSession)
  const completion = vi.spyOn(conversationAPI, 'completion')
  const sent = () => {
    const { messages, regenerate } = completion.mock.calls.at(-1)![0]
    return {
      messages: messages.map(({ content }) => content),
      regenerate: Boolean(regenerate),
    }
  }
  await home.open({
    selectedApp: { id: 'dialog-1', name: 'App' } as DialogApp,
    selectedConversationId: 'conversation-1',
  })

  // Cut off before the completion frame: the service rolls that turn back and
  // still ends with the question as it was before the edit.
  completion.mockResolvedValueOnce(sse(delta('half')))
  await askAgain('one, edited')
  expect(sent()).toEqual({ messages: ['one, edited'], regenerate: true })
  expect(completion.mock.calls[0][0].messages[0].id).toBe('q1')

  completion.mockResolvedValueOnce(sse(delta('re: two'), done))
  await settled(() => home.chat.sendMessage('two'))
  expect(sent()).toEqual({
    messages: ['one, edited', 'half', 'two'],
    regenerate: true,
  })

  completion.mockResolvedValueOnce(sse(delta('re: three'), done))
  await settled(() => home.chat.sendMessage('three'))
  expect(sent().regenerate).toBe(false)

  // The history that replaces the stored one has no empty answers in it.
  completion.mockResolvedValueOnce(sse())
  await settled(() => home.chat.sendMessage('four'))
  completion.mockResolvedValueOnce(sse(delta('re: five'), done))
  await settled(() => home.chat.sendMessage('five'))
  completion.mockResolvedValueOnce(sse(delta('re: five, again'), done))
  await askAgain()
  expect(sent()).toEqual({
    messages: [
      'one, edited',
      'half',
      'two',
      're: two',
      'three',
      're: three',
      'five',
    ],
    regenerate: true,
  })
  expect(home.contents()).toContain('four')
})

it('keeps the documents of a question on retries, in the queue and in its history', async () => {
  vi.spyOn(conversationAPI, 'getConversationDetail').mockResolvedValue({
    id: 'thread',
    messages: [
      { id: 'q0', role: 'user', content: 'saved', doc_ids: ['old'] },
      { id: 'q0', role: 'assistant', content: 're: saved' },
    ],
    reference: [],
  })
  const completion = vi.spyOn(conversationAPI, 'completion')
  const sent = () =>
    completion.mock.calls
      .at(-1)![0]
      .messages.filter(({ role }) => role === 'user')
      .map((message) => message.doc_ids)
  const selectedApp = {
    id: 'app',
    name: 'App',
    kb_ids: ['kb'],
    prompt_config: { system: '{knowledge}' },
  } as DialogApp
  await home.open({ selectedApp, selectedConversationId: 'thread' })
  completion.mockResolvedValueOnce(sse(delta('partial')))
  await settled(() =>
    home.chat.sendMessage('first', [], { docIds: ['main', 'second'] }),
  )
  expect(sent()).toEqual([['old'], ['main', 'second']])
  completion.mockResolvedValueOnce(sse(delta('retry'), done))
  await askAgain('first, edited')
  expect(sent()).toEqual([['old'], ['main', 'second']])
  completion.mockResolvedValueOnce(sse(delta('next'), done))
  await settled(() => {
    home.chat.queue.add('next', { docIds: ['third'] })
    home.chat.queue.resume()
  })
  expect(sent()).toEqual([['old'], ['main', 'second'], ['third']])
  completion.mockResolvedValueOnce(sse(delta('last'), done))
  await settled(() => home.chat.sendMessage('last', [], { docIds: [] }))
  expect(sent().at(-1)).toBeUndefined()

  // The app has no datasets any more, so nothing is limited.
  await home.open({ selectedApp: { ...selectedApp, kb_ids: [] } })
  completion.mockResolvedValueOnce(sse(delta('done'), done))
  await settled(() => home.chat.sendMessage('plain', [], { docIds: ['main'] }))
  expect(sent().at(-1)).toBeUndefined()
})

it('takes retrieval depth from the submitted question on retries and the queue', async () => {
  vi.spyOn(conversationAPI, 'getConversationDetail').mockResolvedValue({
    id: 'thread',
    messages: [],
    reference: [],
  })
  const completion = vi.spyOn(conversationAPI, 'completion')
  await home.open({
    selectedApp: {
      id: 'app',
      name: 'App',
      kb_ids: ['kb'],
      prompt_config: { system: '{knowledge}', reasoning: true },
    } as DialogApp,
    selectedConversationId: 'thread',
  })
  completion.mockResolvedValueOnce(sse(delta('partial')))
  await settled(() => home.chat.sendMessage('first', [], { retrievalDepth: 0 }))
  completion.mockResolvedValueOnce(sse(delta('retry'), done))
  await askAgain()
  expect(completion.mock.calls.at(-1)![0]).toMatchObject({
    regenerate: true,
    reasoning: 0,
  })
  completion.mockResolvedValueOnce(sse(delta('next'), done))
  await settled(() => {
    home.chat.queue.add('next', { retrievalDepth: 4 })
    home.chat.queue.resume()
  })
  completion.mockResolvedValueOnce(sse(delta('last'), done))
  await settled(() => home.chat.sendMessage('last'))
  expect(completion.mock.calls.map(([body]) => body.reasoning)).toEqual([
    0,
    0,
    4,
    undefined,
  ])
  expect(completion.mock.calls.at(-1)![0]).not.toHaveProperty('reasoning')
  for (const [body] of completion.mock.calls)
    for (const message of body.messages)
      expect(message).not.toHaveProperty('retrievalDepth')
})
