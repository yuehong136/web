import { act, useEffect } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { apiClient } from '@/api/client'
import { conversationAPI, type ConversationSession } from '@/api/conversation'
import { toast } from '@/lib/toast'
import { setProductLanguage } from '@/locales/i18n'
import type { DialogApp } from '@/types/api'
import type { ReferenceChunk } from '@/utils/reference-replacer'
import { resetHomeSession } from '../../session/home-session'
import { useHomeChat } from '../useHomeChat'
import {
  answerFrame,
  delta,
  done,
  flush,
  openStream,
  sse,
} from './stream-fixtures'

// W4：引用按帧合并，增量帧的空数组不清空，终帧为准；历史引用只在能对齐时挂上

const app = { id: 'dialog-1', name: 'App' } as DialogApp
type ChatOptions = Parameters<typeof useHomeChat>[0]
const appOptions: ChatOptions = {
  selectedMCPIds: [],
  selectedModelId: '',
  selectedApp: app,
  selectedConversationId: 'conversation-1',
}
let chat: ReturnType<typeof useHomeChat>
let root: Root
let container: HTMLDivElement
let queryClient: QueryClient
const histories = new Map<string, unknown>()

function Surface(options: ChatOptions) {
  const current = useHomeChat(options)
  useEffect(() => {
    chat = current
  }, [current])
  return null
}

const renderSurface = (options: ChatOptions) =>
  act(async () =>
    root.render(
      <QueryClientProvider client={queryClient}>
        <Surface {...options} />
      </QueryClientProvider>,
    ),
  )

const chunk = (
  index: number,
  overrides: Partial<ReferenceChunk> = {},
): ReferenceChunk => ({
  id: `chunk-${index}`,
  content: `片段 ${index}`,
  document_id: 'doc-1',
  document_name: 'harness.pdf',
  dataset_id: 'kb-1',
  similarity: 0.62,
  positions: [[1, 10, 20, 30, 40]],
  document_metadata: { year: 2024 },
  ...overrides,
})
const base = () => [chunk(0), chunk(1), chunk(2, { document_id: 'doc-2' })]

const answer = () => chat.transcript.getMessages().at(-1)
const references = () => answer()?.references

/** Starts an app answer on a stream the test feeds frame by frame. */
const startApp = async () => {
  const stream = openStream()
  vi.spyOn(conversationAPI, 'completion').mockResolvedValue(stream.response)
  let pending: ReturnType<typeof chat.sendMessage> = false
  await act(async () => {
    pending = chat.sendMessage('问题')
    await vi.waitFor(() =>
      expect(conversationAPI.completion).toHaveBeenCalledOnce(),
    )
  })
  const push = (...frames: unknown[]) =>
    act(async () => {
      frames.forEach(stream.push)
      await flush()
    })
  const settle = (end: () => void) =>
    act(async () => {
      end()
      await pending
    })
  return { stream, push, settle }
}

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  await setProductLanguage('zh-CN')
  histories.clear()
  queryClient = new QueryClient()
  vi.spyOn(conversationAPI, 'getConversationDetail').mockImplementation(
    async (_dialogId: string, conversationId: string) =>
      (histories.get(conversationId) ?? {
        messages: [],
      }) as unknown as ConversationSession,
  )
  vi.spyOn(toast, 'error').mockImplementation(() => 1)
  vi.spyOn(toast, 'warning').mockImplementation(() => 1)
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  await renderSurface(appOptions)
})

afterEach(async () => {
  await act(async () => root.unmount())
  resetHomeSession()
  container.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it.each<[string, Partial<ReferenceChunk>]>([
  ['metadata', { document_metadata: { year: 2025 } }],
  ['score', { similarity: 0.91 }],
  ['name', { document_name: 'harness-v2.pdf' }],
  ['positions', { positions: [[3, 12, 22, 32, 42]] }],
  ['image', { image_id: 'kb-1-img-1', doc_type: 'image' }],
])(
  'updates a reference whose %s changes only in the final frame',
  async (_field, change) => {
    const { push } = await startApp()
    await push(answerFrame('部分', { chunks: base() }))
    const received = references()!
    expect(received).toEqual(base())

    const final = base()
    final[1] = { ...final[1], ...change }
    await push(
      answerFrame('部分 [ID:1]', { chunks: final }, { final: true }),
      done,
    )

    expect(references()).toEqual(final)
    // 没变的条目沿用原对象
    expect(references()![0]).toBe(received[0])
    expect(answer()?.status).toBeUndefined()
  },
)

it('retains repeated REST deltas when the final citation frame omits already sent text', async () => {
  const { push, settle, stream } = await startApp()
  await push(
    { code: 0, data: { answer: 'Again', final: false } },
    { code: 0, data: { answer: 'Again [ID:0]', final: false } },
    {
      code: 0,
      data: { answer: '', final: true, reference: { chunks: [chunk(0)] } },
    },
    { code: 0, data: true },
  )
  await settle(stream.close)
  expect(answer()?.content).toBe('AgainAgain [ID:0]')
  expect(references()).toEqual([chunk(0)])
})

it('keeps the same references array while frames repeat the snapshot', async () => {
  const { push } = await startApp()
  await push(answerFrame('第一段', { chunks: base() }))
  const received = references()

  await push(answerFrame('第二段', { chunks: base() }))
  expect(answer()?.content).toBe('第一段第二段')
  expect(references()).toBe(received)

  // 什么都没变的帧不产生新的消息列表
  const messages = chat.transcript.getMessages()
  await push(answerFrame('', { chunks: base() }))
  expect(chat.transcript.getMessages()).toBe(messages)

  await push(
    answerFrame('第一段第二段', { chunks: base() }, { final: true }),
    done,
  )
  expect(references()).toBe(received)
})

it('keeps references through empty incremental frames and lets the final frame decide', async () => {
  const { push } = await startApp()
  await push(answerFrame('甲', { chunks: base() }))
  const received = references()

  // 真实后端的增量帧：reference 为 {chunks: []} 或 {}
  await push(answerFrame('乙', { chunks: [] }), delta('丙'))
  expect(answer()?.content).toBe('甲乙丙')
  expect(references()).toBe(received)

  const final = [chunk(7), chunk(8)]
  await push(answerFrame('甲乙丙 [ID:0]', { chunks: final }, { final: true }))
  expect(references()).toEqual(final)
})

it.each([
  ['without a chunks key (no knowledge base)', {}],
  ['with an empty chunks list', { chunks: [] }],
])(
  'clears references when the final frame is explicitly empty %s',
  async (_case, reference) => {
    const { push } = await startApp()
    await push(answerFrame('部分', { chunks: base() }))
    await push(answerFrame('完整回答', reference, { final: true }), done)

    expect(answer()?.content).toBe('完整回答')
    expect(references()).toEqual([])
    expect(answer()?.status).toBeUndefined()
  },
)

it('keeps received references when a failing final frame carries none', async () => {
  const { push, settle, stream } = await startApp()
  await push(answerFrame('部分', { chunks: base() }))
  const received = references()
  await push(
    answerFrame(
      '部分 **ERROR**: AUTH_ERROR - invalid key sk-1',
      {},
      { final: true },
    ),
    done,
  )
  await settle(() => stream.close())

  expect(answer()?.content).toBe('部分')
  expect(references()).toBe(received)
  expect(answer()?.status).toEqual({ kind: 'business', partial: true })
})

it('ignores references carried by an error frame', async () => {
  const { push, settle, stream } = await startApp()
  await push(answerFrame('部分', { chunks: base() }))
  const received = references()
  await push({
    retcode: 500,
    retmsg: 'upstream secret',
    data: {
      answer: '**ERROR**: upstream secret',
      reference: { chunks: [chunk(9)] },
    },
  })
  await settle(() => stream.close())

  expect(references()).toBe(received)
  expect(answer()?.status).toEqual({ kind: 'business', partial: true })
})

it('reads keyed chunks with their reference index and key', async () => {
  const { push } = await startApp()
  await push(
    answerFrame(
      '依据 [ID:2] 与 [ID:10]',
      { chunks: { '10': chunk(10), '0': chunk(0), '2': chunk(2) } },
      { final: true },
    ),
    done,
  )

  expect(
    references()?.map((item) => [
      item.id,
      item.reference_index,
      item.reference_key,
    ]),
  ).toEqual([
    ['chunk-0', 0, '0'],
    ['chunk-2', 2, '2'],
    ['chunk-10', 10, '10'],
  ])
})

it('keeps citation positions for repeated, out-of-order and same-document chunks', async () => {
  const { push } = await startApp()
  // 同一片段出现两次、同文档多段：编号按位置对应，不去重也不重排
  const final = [
    chunk(0),
    chunk(1),
    chunk(0),
    chunk(3, { document_id: 'doc-2' }),
  ]
  await push(
    answerFrame(
      '乙[ID:3]甲[ID:0][ID:0]丁[ID:2]缺[ID:9]',
      { chunks: final },
      { final: true },
    ),
    done,
  )

  expect(answer()?.content).toBe('乙[ID:3]甲[ID:0][ID:0]丁[ID:2]缺[ID:9]')
  expect(references()).toEqual(final)
})

it('keeps the final references of an answer stopped before the stream closes', async () => {
  const { push } = await startApp()
  await push(
    answerFrame('完整回答 [ID:0]', { chunks: base() }, { final: true }),
  )
  await act(async () => chat.stopStreaming())

  expect(references()).toEqual(base())
  expect(answer()?.status).toEqual({ kind: 'stopped', partial: true })
})

it('keeps received references when the connection breaks afterwards', async () => {
  const { push, settle, stream } = await startApp()
  await push(
    answerFrame('完整回答 [ID:0]', { chunks: base() }, { final: true }),
  )
  await settle(() => stream.fail(new TypeError('network error')))

  expect(references()).toEqual(base())
  expect(answer()?.status).toEqual({ kind: 'network', partial: true })
})

const prologue = { role: 'assistant', content: '你好，我是助手' }
const turn = (index: number) => [
  { id: `turn-${index}`, role: 'user', content: `问题 ${index}` },
  { id: `turn-${index}`, role: 'assistant', content: `回答 ${index} [ID:0]` },
]
const shownReferences = () =>
  chat.transcript
    .getMessages()
    .map((msg) => msg.references?.map((item) => item.id) ?? [])

it('retains the first reply’s citations when a later turn is retried and history is reopened', async () => {
  const cited = { chunks: [chunk(1)] }
  const retried = { chunks: [chunk(2)] }
  const post = vi
    .spyOn(apiClient, 'post')
    .mockResolvedValueOnce(
      sse(answerFrame('Answer [ID:0]', cited, { final: true }), done),
    )
    .mockResolvedValueOnce(sse(delta('Partial')))
    .mockResolvedValueOnce(
      sse(answerFrame('Retry [ID:0]', retried, { final: true }), done),
    )
  await act(async () => {
    await chat.sendMessage('First')
  })
  const firstId = chat.transcript.getMessages()[0].id
  expect(post.mock.calls[0][1].messages).toEqual([
    expect.objectContaining({ role: 'user', content: 'First', id: firstId }),
  ])
  expect(references()).toEqual(cited.chunks)
  await act(async () => {
    await chat.sendMessage('Second')
  })
  expect(post.mock.calls[1][1].messages).toHaveLength(1)
  expect(post.mock.calls[1][1].messages[0].id).not.toBe(firstId)
  await act(async () => {
    expect(chat.retryAnswer(answer()!.id)).toBe(true)
    await flush()
  })
  const branch = post.mock.calls[2][1]
  const secondId = chat.transcript.getMessages()[2].id
  expect(secondId).toBe(post.mock.calls[1][1].messages[0].id)
  expect(branch.pass_all_history_messages).toBe(true)
  expect(branch.messages).toMatchObject([
    { role: 'user', content: 'First', id: firstId },
    { role: 'assistant', content: 'Answer [ID:0]', id: firstId },
    { role: 'user', content: 'Second', id: secondId },
  ])
  expect(answer()?.content).toBe('Retry [ID:0]')
  // The server rebuilds reference groups from the saved replies by turn ID.
  const saved = new Map([[post.mock.calls[0][1].messages[0].id, cited]])
  histories.set('conversation-1', {
    messages: [
      ...branch.messages,
      { id: secondId, role: 'assistant', content: answer()?.content },
    ],
    reference: [saved.get(branch.messages[1].id) ?? { chunks: [] }, retried],
  })
  await renderSurface({
    ...appOptions,
    selectedConversationId: 'conversation-2',
  })
  await renderSurface(appOptions)
  await vi.waitFor(() => expect(chat.isLoadingHistory).toBe(false))
  expect(shownReferences()).toEqual([[], ['chunk-1'], [], ['chunk-2']])
  expect(chat.transcript.getMessages()[0].id).toBe(firstId)
  expect(new Set(chat.transcript.getMessages().map(({ id }) => id)).size).toBe(
    4,
  )
})

it('shows history references when every answer has its reference group', async () => {
  histories.set('conversation-2', {
    messages: [prologue, ...turn(1), ...turn(2)],
    reference: [
      { chunks: [chunk(0), chunk(1)], doc_aggs: [], total: 2 },
      { chunks: { '0': chunk(5) }, doc_aggs: [], total: 1 },
    ],
  })
  await renderSurface({
    ...appOptions,
    selectedConversationId: 'conversation-2',
  })

  await vi.waitFor(() => expect(chat.isLoadingHistory).toBe(false))
  expect(shownReferences()).toEqual([
    [],
    [],
    ['chunk-0', 'chunk-1'],
    [],
    ['chunk-5'],
  ])
  expect(chat.transcript.getMessages()[4].references?.[0].reference_index).toBe(
    0,
  )
})

it('shows no history references when answers and reference groups disagree', async () => {
  // 第二轮停止过：回答被下一次请求写回，引用组没有追加
  histories.set('conversation-2', {
    messages: [prologue, ...turn(1), ...turn(2), ...turn(3)],
    reference: [
      { chunks: [chunk(0)], doc_aggs: [], total: 1 },
      { chunks: [chunk(1)], doc_aggs: [], total: 1 },
    ],
  })
  await renderSurface({
    ...appOptions,
    selectedConversationId: 'conversation-2',
  })

  await vi.waitFor(() => expect(chat.isLoadingHistory).toBe(false))
  expect(chat.transcript.getMessages()).toHaveLength(7)
  expect(shownReferences()).toEqual([[], [], [], [], [], [], []])
  // 正文保持原样，不丢失 [ID:n]
  expect(chat.transcript.getMessages()[2].content).toBe('回答 1 [ID:0]')
})

it('sends each kept answer back with its rating and time when a later one is regenerated', async () => {
  const question = (id: string) => ({ role: 'user', id, content: id })
  const reply = (id: string, saved: object) => ({
    role: 'assistant',
    id,
    content: `Answer ${id}`,
    ...saved,
  })
  const liked = { thumbup: true, created_at: 1766640000.25 }
  const disliked = {
    thumbup: false,
    feedback: 'No source.',
    created_at: 1766640060,
  }
  histories.set('conversation-2', {
    messages: [
      { role: 'assistant', content: 'Welcome' },
      question('q1'),
      reply('q1', liked),
      question('q2'),
      reply('q2', disliked),
      question('q3'),
      reply('q3', { created_at: 1766640120 }),
    ],
  })
  await renderSurface({
    ...appOptions,
    selectedConversationId: 'conversation-2',
  })
  await vi.waitFor(() => expect(chat.isLoadingHistory).toBe(false))
  const post = vi
    .spyOn(apiClient, 'post')
    .mockResolvedValue(sse(delta('Again'), done))
  await act(async () => {
    expect(chat.retryAnswer(answer()!.id)).toBe(true)
    await flush()
  })
  const body = JSON.parse(JSON.stringify(post.mock.calls[0][1]))
  expect(body.pass_all_history_messages).toBe(true)
  expect(body.messages).toEqual([
    { role: 'assistant', content: 'Welcome' },
    question('q1'),
    reply('q1', liked),
    question('q2'),
    reply('q2', disliked),
    expect.objectContaining({ role: 'user', content: 'q3' }),
  ])
})

it('shows when the server saved each answer, and no time where it kept none', async () => {
  histories.set('conversation-2', {
    messages: [
      { role: 'assistant', content: 'Welcome' },
      { role: 'user', id: 'q1', content: 'Q' },
      { role: 'assistant', id: 'q1', content: 'A', created_at: 1766640000 },
      { role: 'user', id: 'q2', content: 'Q' },
      { role: 'assistant', id: 'q2', content: 'A', created_at: 'soon' },
    ],
  })
  await renderSurface({
    ...appOptions,
    selectedConversationId: 'conversation-2',
  })
  await vi.waitFor(() => expect(chat.isLoadingHistory).toBe(false))
  expect(
    chat.transcript.getMessages().map(({ timestamp }) => timestamp),
  ).toEqual([
    undefined,
    undefined,
    new Date(1766640000 * 1000).toISOString(),
    undefined,
    undefined,
  ])
})

it('restores model attribution paired to the saved turn without borrowing another turn or current app', async () => {
  histories.set('identity-history', {
    messages: [
      {
        role: 'user',
        id: 'saved-turn',
        content: 'Question',
        model_identity: {
          reference: '117',
          label: 'Historical model',
          provider: 'OpenAI',
        },
      },
      { role: 'assistant', id: 'saved-turn', content: 'Answer' },
      { role: 'assistant', id: 'other-turn', content: 'Unattributed answer' },
    ],
  })
  await renderSurface({
    ...appOptions,
    selectedConversationId: 'identity-history',
  })
  await flush()
  expect(chat.transcript.getMessages()[1].modelIdentity).toEqual({
    reference: '117',
    label: 'Historical model',
    provider: 'OpenAI',
  })
  expect(chat.transcript.getMessages()[2].modelIdentity).toBeUndefined()
})

it('preserves direct sources without attaching a stale group to a pending turn', async () => {
  histories.set('pending', {
    messages: [
      ...turn(1),
      ...turn(2).slice(0, 1),
      { id: 'turn-2', role: 'assistant', content: '' },
    ],
    reference: [{ chunks: [chunk(1)] }, { chunks: [chunk(9)] }],
  })
  await renderSurface({ ...appOptions, selectedConversationId: 'pending' })
  await vi.waitFor(() => expect(chat.isLoadingHistory).toBe(false))
  expect(shownReferences()).toEqual([[], ['chunk-1'], [], []])
  histories.set('embedded', {
    messages: [
      ...turn(1).slice(0, 1),
      {
        id: 'turn-1',
        role: 'assistant',
        content: '',
        reference: { chunks: [chunk(3)] },
      },
    ],
  })
  await renderSurface({ ...appOptions, selectedConversationId: 'embedded' })
  await vi.waitFor(() => expect(chat.isLoadingHistory).toBe(false))
  expect(shownReferences()).toEqual([[], ['chunk-3']])
})
