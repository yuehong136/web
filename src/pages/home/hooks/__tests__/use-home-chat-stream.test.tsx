import { act, useEffect } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  conversationAPI,
  type ConversationSession,
  type ConversationSessionMessage,
} from '@/api/conversation'
import { chatKeys } from '@/hooks/use-chat-request'
import { createInitialAgentTimelineState } from '@/lib/streaming'
import { toast } from '@/lib/toast'
import { useAuthStore } from '@/stores/auth'
import i18n, { setProductLanguage } from '@/locales/i18n'
import type { DialogApp } from '@/types/api'
import { streamMCPAgentChat } from '../../utils/mcp-agent-stream'
import { resetHomeSession } from '../../session/home-session'
import { useHomeChat } from '../useHomeChat'
import {
  deferred,
  delta,
  done,
  flush,
  openStream,
  sse,
} from './stream-fixtures'

vi.mock('../../utils/mcp-agent-stream', () => ({
  streamMCPAgentChat: vi.fn(),
}))

const app = { id: 'dialog-1', name: 'App' } as DialogApp
type ChatOptions = Parameters<typeof useHomeChat>[0]
const defaultOptions: ChatOptions = {
  selectedMCPIds: [],
  selectedModelId: '',
  selectedApp: app,
  selectedConversationId: 'conversation-1',
}
let chat: ReturnType<typeof useHomeChat>
let root: Root
let container: HTMLDivElement
let queryClient: QueryClient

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

const select = (
  selectedConversationId: string | null,
  options: Partial<ChatOptions> = {},
) => renderSurface({ ...defaultOptions, ...options, selectedConversationId })

const session = (
  id: string,
  messages: ConversationSessionMessage[] = [],
): ConversationSession => ({ id, messages, reference: [] })

const historyOf = (...contents: string[]) => ({
  messages: contents.map((content, index) => ({
    id: `history-${content}`,
    role: index % 2 ? 'assistant' : 'user',
    content,
  })),
})

// 按会话 id 返回历史；未登记的会话返回空历史
const histories = new Map<string, Promise<unknown>>()

const send = async (response: Response) => {
  vi.spyOn(conversationAPI, 'completion').mockResolvedValue(response)
  await act(async () => chat.sendMessage('问题'))
}

const answer = () => chat.transcript.getMessages().at(-1)
const contents = () => chat.transcript.getMessages().map((msg) => msg.content)

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  await setProductLanguage('zh-CN')
  histories.clear()
  queryClient = new QueryClient()
  vi.mocked(streamMCPAgentChat).mockReset()
  vi.spyOn(conversationAPI, 'getConversationDetail').mockImplementation(
    (_dialogId: string, conversationId: string) =>
      (histories.get(conversationId) ??
        Promise.resolve({ messages: [] })) as Promise<ConversationSession>,
  )
  vi.spyOn(toast, 'error').mockImplementation(() => 1)
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  await renderSurface(defaultOptions)
})

afterEach(async () => {
  await act(async () => root.unmount())
  resetHomeSession()
  container.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('shows the final answer with inserted citations once instead of appending it', async () => {
  const chunks = [{ id: 'chunk-0', content: '原文', doc_id: 'doc-1' }]
  await send(
    sse(
      { retcode: 0, data: { answer: '根据文档，', reference: {} } },
      { retcode: 0, data: { answer: '答案是 42。', reference: {} } },
      {
        retcode: 0,
        data: {
          answer: '根据文档，答案是 42 [ID:0]。',
          reference: { chunks },
          final: true,
        },
      },
      { retcode: 0, data: true },
    ),
  )

  expect(answer()?.role).toBe('assistant')
  expect(answer()?.content).toBe('根据文档，答案是 42 [ID:0]。')
  expect(answer()?.references).toEqual(chunks)
  expect(answer()?.status).toBeUndefined()
  expect(answer()?.completionConfirmed).toBe(true)
  expect(toast.error).not.toHaveBeenCalled()
})

it('accepts one send at a time and reopens once the answer settles', async () => {
  const pending = deferred<Response>()
  vi.spyOn(conversationAPI, 'completion').mockReturnValue(pending.promise)

  let first: ReturnType<typeof chat.sendMessage> = false
  let second: ReturnType<typeof chat.sendMessage> = false
  await act(async () => {
    first = chat.sendMessage('第一条')
    second = chat.sendMessage('第二条')
  })

  expect(first).not.toBe(false)
  expect(second).toBe(false)
  expect(chat.isSendPending).toBe(true)
  expect(conversationAPI.completion).toHaveBeenCalledTimes(1)
  expect(chat.sendMessage('生成中再按 Enter')).toBe(false)

  await act(async () => {
    pending.resolve(
      sse(
        { retcode: 0, data: { answer: '完成', reference: {} } },
        { retcode: 0, data: true },
      ),
    )
    await first
  })

  expect(chat.isSendPending).toBe(false)
  expect(
    chat.transcript.getMessages().filter((msg) => msg.role === 'user'),
  ).toHaveLength(1)
  await send(sse({ retcode: 0, data: true }))
  expect(
    chat.transcript.getMessages().filter((msg) => msg.role === 'user'),
  ).toHaveLength(2)
})

it('rejects a repeated send while a new conversation is still being created', async () => {
  await renderSurface({ ...defaultOptions, selectedConversationId: null })
  const created = deferred<ConversationSession>()
  const createConversation = vi
    .spyOn(conversationAPI, 'createConversation')
    .mockReturnValue(created.promise)
  vi.spyOn(conversationAPI, 'completion').mockResolvedValue(
    sse({ retcode: 0, data: true }),
  )

  let first: ReturnType<typeof chat.sendMessage> = false
  await act(async () => {
    first = chat.sendMessage('新会话第一条')
  })
  expect(chat.sendMessage('连续 Enter')).toBe(false)

  await act(async () => {
    created.resolve(session('conversation-new'))
    await first
  })

  expect(createConversation).toHaveBeenCalledTimes(1)
  expect(conversationAPI.completion).toHaveBeenCalledTimes(1)
})

it('rejects an MCP send without a chat model so the draft can stay', async () => {
  await renderSurface({ ...defaultOptions, selectedApp: null })

  expect(chat.sendMessage('没有模型')).toBe(false)
  expect(toast.error).toHaveBeenCalledWith(
    i18n.t('home.input.selectModelFirst'),
  )
  expect(chat.transcript.getMessages()).toHaveLength(0)
})

it('shows the last selected conversation when an earlier history answers late', async () => {
  const slowA = deferred<unknown>()
  histories.set('conversation-a', slowA.promise)
  histories.set(
    'conversation-b',
    Promise.resolve(historyOf('B 的问题', 'B 的回答')),
  )

  await select('conversation-a')
  expect(chat.isLoadingHistory).toBe(true)
  await select('conversation-b')

  expect(chat.currentConversationId).toBe('conversation-b')
  expect(contents()).toEqual(['B 的问题', 'B 的回答'])
  expect(chat.isLoadingHistory).toBe(false)

  await act(async () => {
    slowA.resolve(historyOf('A 的问题', 'A 的回答'))
    await flush()
  })

  expect(chat.currentConversationId).toBe('conversation-b')
  expect(contents()).toEqual(['B 的问题', 'B 的回答'])
})

it('lets the last selection win when going from A to B and back to A', async () => {
  histories.set(
    'conversation-a',
    Promise.resolve(historyOf('A 的问题', 'A 的回答')),
  )
  await select('conversation-a')
  const slowB = deferred<unknown>()
  histories.set('conversation-b', slowB.promise)
  await select('conversation-b')
  const againA = deferred<unknown>()
  histories.set('conversation-a', againA.promise)
  await select('conversation-a')

  await act(async () => {
    slowB.resolve(historyOf('B 的问题', 'B 的回答'))
    await flush()
  })
  // B 晚到：既不落地，也不提前结束 A 的加载
  expect(chat.transcript.getMessages()).toEqual([])
  expect(chat.isLoadingHistory).toBe(true)

  await act(async () => {
    againA.resolve(historyOf('A 的问题', 'A 的回答'))
    await flush()
  })
  expect(chat.currentConversationId).toBe('conversation-a')
  expect(contents()).toEqual(['A 的问题', 'A 的回答'])
  expect(chat.isLoadingHistory).toBe(false)
})

it('gives each history message its own id when a question and its answer share one', async () => {
  histories.set(
    'conversation-a',
    Promise.resolve({
      messages: [
        { id: 'turn-1', role: 'user', content: '问题' },
        { id: 'turn-1', role: 'assistant', content: '回答' },
      ],
    }),
  )
  await select('conversation-a')

  expect(contents()).toEqual(['问题', '回答'])
  expect(chat.transcript.getMessages()[0].id).toBe('turn-1')
  expect(new Set(chat.transcript.getMessages().map((msg) => msg.id)).size).toBe(
    2,
  )
})

it('starts a clean conversation when a new one is opened while history loads', async () => {
  const slowA = deferred<unknown>()
  histories.set('conversation-a', slowA.promise)
  await select('conversation-a')
  await select(null)
  expect(chat.isLoadingHistory).toBe(false)

  await act(async () => {
    slowA.resolve(historyOf('A 的问题', 'A 的回答'))
    await flush()
  })
  expect(chat.transcript.getMessages()).toEqual([])
  expect(chat.currentConversationId).toBeNull()

  vi.spyOn(conversationAPI, 'createConversation').mockResolvedValue(
    session('conversation-new'),
  )
  const completion = vi
    .spyOn(conversationAPI, 'completion')
    .mockResolvedValue(sse(done))
  await act(async () => chat.sendMessage('新会话的问题'))

  expect(conversationAPI.createConversation).toHaveBeenCalledWith(
    'dialog-1',
    '新会话的问题',
  )
  expect(completion.mock.calls[0][0]).toMatchObject({
    chat_id: 'dialog-1',
    session_id: 'conversation-new',
    messages: [{ role: 'user', content: '新会话的问题' }],
  })
})

it('clears the history spinner when creating the conversation fails', async () => {
  await select(null)
  const createConversation = vi
    .spyOn(conversationAPI, 'createConversation')
    .mockRejectedValueOnce(new Error('network down'))
  await act(async () => chat.sendMessage('第一条'))

  expect(chat.isLoadingHistory).toBe(false)
  expect(chat.isSendPending).toBe(false)

  createConversation.mockResolvedValue(session('conversation-new'))
  vi.spyOn(conversationAPI, 'completion').mockResolvedValue(sse(done))
  let retry: ReturnType<typeof chat.sendMessage> = false
  await act(async () => {
    retry = chat.sendMessage('再试一次')
    await retry
  })
  expect(retry).not.toBe(false)
  expect(conversationAPI.completion).toHaveBeenCalledTimes(1)
})

it('loads the opening of a new conversation and keeps streaming after adopting its id', async () => {
  const adopted: Array<string | null> = []
  const options = {
    onConversationIdChange: (id: string | null) => adopted.push(id),
  }
  await select(null, options)
  // 创建结果自带应用开场白，不再单独读取会话详情
  vi.spyOn(conversationAPI, 'createConversation').mockResolvedValue(
    session('conversation-new', [
      { id: 'opening', role: 'assistant', content: '你好，我是助手' },
    ]),
  )
  const stream = openStream()
  const completion = vi
    .spyOn(conversationAPI, 'completion')
    .mockResolvedValue(stream.response)
  const invalidate = vi.spyOn(queryClient, 'invalidateQueries')

  let pending: ReturnType<typeof chat.sendMessage> = false
  await act(async () => {
    pending = chat.sendMessage('第一条')
    await flush()
  })
  expect(adopted).toEqual(['conversation-new'])
  // 侧栏会话列表随之刷新，新会话的标题能与选中项对应
  expect(invalidate).toHaveBeenCalledWith({
    queryKey: chatKeys.conversationsByDialog('dialog-1'),
  })
  expect(completion.mock.calls[0][0].messages).toEqual([
    { role: 'assistant', content: '你好，我是助手' },
    {
      role: 'user',
      content: '第一条',
      id: chat.transcript.getMessages()[1].id,
    },
  ])

  // HomePage 把新会话写回选中项；这是本次发送自己的会话，流式不受影响
  await select('conversation-new', options)
  await act(async () => {
    stream.push(delta('回答'))
    stream.push(done)
    stream.close()
    await pending
  })

  expect(contents()).toEqual(['你好，我是助手', '第一条', '回答'])
  expect(chat.currentConversationId).toBe('conversation-new')
  expect(completion.mock.calls[0][1]?.signal?.aborted).toBe(false)
  expect(
    vi
      .mocked(conversationAPI.getConversationDetail)
      .mock.calls.map(([dialogId, id]) => `${dialogId}/${id}`),
  ).toEqual(['dialog-1/conversation-1'])
})

it('drops the answer of a conversation that was switched away mid-stream', async () => {
  const stream = openStream()
  const completion = vi
    .spyOn(conversationAPI, 'completion')
    .mockResolvedValueOnce(stream.response)
    .mockResolvedValueOnce(sse(done))
  let pending: ReturnType<typeof chat.sendMessage> = false
  await act(async () => {
    pending = chat.sendMessage('A 的问题')
    await flush()
  })
  await act(async () => {
    stream.push(delta('A 的部分'))
    await flush()
  })
  expect(answer()?.content).toBe('A 的部分')

  histories.set(
    'conversation-b',
    Promise.resolve(historyOf('B 的问题', 'B 的回答')),
  )
  await select('conversation-b')

  // 切换只收回本地订阅：连接被中止，流式状态复位，旧消息不再显示
  expect(completion.mock.calls[0][1]?.signal?.aborted).toBe(true)
  expect(chat.isStreaming).toBe(false)
  expect(contents()).toEqual(['B 的问题', 'B 的回答'])

  await act(async () => {
    stream.push(delta('A 晚到的正文'))
    stream.close()
    await pending
    await flush()
  })
  expect(contents()).toEqual(['B 的问题', 'B 的回答'])
  expect(toast.error).not.toHaveBeenCalled()

  await act(async () => chat.sendMessage('B 的追问'))
  expect(completion.mock.calls[1][0].session_id).toBe('conversation-b')
})

it('ignores a late error from a request whose conversation was switched away', async () => {
  const pending = deferred<Response>()
  vi.spyOn(conversationAPI, 'completion').mockReturnValue(pending.promise)
  let sendA: ReturnType<typeof chat.sendMessage> = false
  await act(async () => {
    sendA = chat.sendMessage('A 的问题')
  })

  histories.set(
    'conversation-b',
    Promise.resolve(historyOf('B 的问题', 'B 的回答')),
  )
  await select('conversation-b')
  await act(async () => {
    pending.reject(new Error('upstream secret'))
    await sendA
  })

  expect(toast.error).not.toHaveBeenCalled()
  expect(contents()).toEqual(['B 的问题', 'B 的回答'])
  expect(chat.isStreaming).toBe(false)
  expect(chat.isSendPending).toBe(false)
})

it('abandons a first send whose new conversation was replaced by another selection', async () => {
  const adopted: Array<string | null> = []
  const options = {
    onConversationIdChange: (id: string | null) => adopted.push(id),
  }
  await select(null, options)
  const created = deferred<ConversationSession>()
  vi.spyOn(conversationAPI, 'createConversation').mockReturnValue(
    created.promise,
  )
  const completion = vi.spyOn(conversationAPI, 'completion')
  const slowB = deferred<unknown>()
  histories.set('conversation-b', slowB.promise)

  let pending: ReturnType<typeof chat.sendMessage> = false
  await act(async () => {
    pending = chat.sendMessage('第一条')
  })
  await select('conversation-b', options)
  await act(async () => {
    created.resolve(session('conversation-new'))
    await pending
  })

  // 被取代的创建不接管选中项、不发请求，也不提前结束 B 的加载
  expect(adopted).toEqual([])
  expect(completion).not.toHaveBeenCalled()
  expect(chat.isLoadingHistory).toBe(true)

  await act(async () => {
    slowB.resolve(historyOf('B 的问题', 'B 的回答'))
    await flush()
  })
  expect(chat.currentConversationId).toBe('conversation-b')
  expect(contents()).toEqual(['B 的问题', 'B 的回答'])
  expect(chat.isLoadingHistory).toBe(false)
  expect(chat.isSendPending).toBe(false)
})

it('abandons a first send when the app changes while its conversation is created', async () => {
  const adopted: Array<string | null> = []
  const options = {
    onConversationIdChange: (id: string | null) => adopted.push(id),
  }
  await select(null, options)
  const created = deferred<ConversationSession>()
  vi.spyOn(conversationAPI, 'createConversation').mockReturnValue(
    created.promise,
  )
  const completion = vi.spyOn(conversationAPI, 'completion')

  let pending: ReturnType<typeof chat.sendMessage> = false
  await act(async () => {
    pending = chat.sendMessage('第一条')
  })
  const otherApp = { id: 'dialog-2', name: 'Other' } as DialogApp
  await select(null, { ...options, selectedApp: otherApp })
  await act(async () => {
    created.resolve(session('conversation-new'))
    await pending
  })

  expect(adopted).toEqual([])
  expect(completion).not.toHaveBeenCalled()
  expect(chat.transcript.getMessages()).toEqual([])
  expect(chat.isLoadingHistory).toBe(false)
})

it('keeps a stopped answer and streams the next send into its own message', async () => {
  const first = openStream()
  const second = openStream()
  const completion = vi
    .spyOn(conversationAPI, 'completion')
    .mockResolvedValueOnce(first.response)
    .mockResolvedValueOnce(second.response)

  let firstSend: ReturnType<typeof chat.sendMessage> = false
  await act(async () => {
    firstSend = chat.sendMessage('第一问')
    await flush()
  })
  await act(async () => {
    first.push(delta('第一段'))
    await flush()
  })
  await act(async () => {
    chat.stopStreaming()
    await firstSend
  })
  expect(chat.isStreaming).toBe(false)
  expect(chat.isSendPending).toBe(false)

  let secondSend: ReturnType<typeof chat.sendMessage> = false
  await act(async () => {
    secondSend = chat.sendMessage('第二问')
    await flush()
  })
  expect(secondSend).not.toBe(false)
  await act(async () => {
    first.push(delta('第一段晚到的内容'))
    second.push(delta('第二段'))
    second.push(done)
    second.close()
    await secondSend
  })

  expect(contents()).toEqual(['第一问', '第一段', '第二问', '第二段'])
  expect(completion.mock.calls[0][1]?.signal?.aborted).toBe(true)
  expect(completion.mock.calls[1][1]?.signal?.aborted).toBe(false)
  expect(chat.isStreaming).toBe(false)
  expect(toast.error).not.toHaveBeenCalled()
})

it.each(['app', 'model'])(
  'can stop a %s turn before its stream module is ready without sending',
  async (mode) => {
    const completion = vi.spyOn(conversationAPI, 'completion')
    if (mode === 'model')
      await select(null, { selectedApp: null, selectedModelId: 'qwen-plus' })
    await act(async () => {
      const pending = chat.sendMessage('cancel before transport')
      chat.stopStreaming()
      await pending
    })
    expect(streamMCPAgentChat).not.toHaveBeenCalled()
    expect(completion).not.toHaveBeenCalled()
    expect(chat.isStreaming).toBe(false)
    expect(chat.transcript.getMessages().at(-1)?.status?.kind).toBe('stopped')
  },
)

it('updates MCP answers by message id and drops updates from a stopped run', async () => {
  await select(null, { selectedApp: null, selectedModelId: 'qwen-plus' })
  const runs: Array<{ emit: (text: string) => void; finish: () => void }> = []
  vi.mocked(streamMCPAgentChat).mockImplementation(
    ({ onState, signal }) =>
      new Promise((resolve) => {
        let answer = ''
        signal.addEventListener('abort', () => resolve({ reason: 'aborted' }))
        runs.push({
          emit: (text) => {
            answer = text
            onState({ ...createInitialAgentTimelineState(), answer })
          },
          // 完成帧到达后连接结束
          finish: () => {
            onState({
              ...createInitialAgentTimelineState(),
              answer,
              final: true,
            })
            resolve({ reason: 'eof' })
          },
        })
      }),
  )

  let first: ReturnType<typeof chat.sendMessage> = false
  await act(async () => {
    first = chat.sendMessage('第一问')
  })
  await act(async () => runs[0].emit('第一段'))
  await act(async () => {
    chat.stopStreaming()
    await first
  })

  let second: ReturnType<typeof chat.sendMessage> = false
  await act(async () => {
    second = chat.sendMessage('第二问')
  })
  await act(async () => {
    // 已停止的运行仍回调状态：归属已收回，不能写进任何消息
    runs[0].emit('第一段晚到的内容')
    runs[1].emit('第二段')
    runs[1].finish()
    await second
  })

  expect(contents()).toEqual(['第一问', '第一段', '第二问', '第二段'])
  expect(chat.transcript.getMessages().some((msg) => msg.isStreaming)).toBe(
    false,
  )
  expect(chat.isStreaming).toBe(false)
})

it('drops the previous identity stream and reloads history for the new identity', async () => {
  const stream = openStream()
  const completion = vi
    .spyOn(conversationAPI, 'completion')
    .mockResolvedValue(stream.response)
  await act(async () => {
    void chat.sendMessage('问题')
    await flush()
  })

  histories.set(
    'conversation-1',
    Promise.resolve(historyOf('新身份的问题', '新身份的回答')),
  )
  await select('conversation-1', { identity: 'user-b:tenant-b' })

  expect(completion.mock.calls[0][1]?.signal?.aborted).toBe(true)
  expect(chat.isStreaming).toBe(false)
  expect(contents()).toEqual(['新身份的问题', '新身份的回答'])
})

// Leaving Home used to abort the request. The conversation now belongs to the
// visit: only a stop, another scope or another identity ends it.
it('keeps the answer streaming while Home is away and shows it on return', async () => {
  const stream = openStream()
  const completion = vi
    .spyOn(conversationAPI, 'completion')
    .mockResolvedValue(stream.response)
  let pending: ReturnType<typeof chat.sendMessage> = false
  await act(async () => {
    pending = chat.sendMessage('问题')
    await flush()
  })
  stream.push(delta('离开前，'))
  await act(async () => flush())

  await act(async () => root.unmount())
  expect(completion.mock.calls[0][1]?.signal?.aborted).toBe(false)
  stream.push(delta('离开后继续，'))
  await flush()

  root = createRoot(container)
  await renderSurface(defaultOptions)
  expect(chat.isStreaming).toBe(true)
  expect(answer()?.content).toBe('离开前，离开后继续，')
  // The conversation was still there, so its history is not read again.
  expect(conversationAPI.getConversationDetail).toHaveBeenCalledOnce()

  await act(async () => {
    stream.push(delta('回来看完。'))
    stream.push(done)
    stream.close()
    await pending
  })
  expect(answer()?.content).toBe('离开前，离开后继续，回来看完。')
  expect(answer()?.completionConfirmed).toBe(true)
  expect(completion).toHaveBeenCalledOnce()
  expect(toast.error).not.toHaveBeenCalled()
})

it('freezes submitted MCP names/model on both messages without sending display metadata', async () => {
  vi.mocked(streamMCPAgentChat).mockImplementation(async ({ onState }) => {
    onState({ ...createInitialAgentTimelineState(), final: true })
    return { reason: 'eof' }
  })
  await select(null, {
    selectedApp: null,
    identity: 'user-a:tenant-a',
    selectedModelId: 'model-a',
    selectedMCPIds: ['server-a'],
    selectedMCPServers: [
      {
        id: 'server-a',
        name: 'Research server',
        server_type: 'sse',
        url: 'https://fixture.invalid',
      },
    ],
  })
  await act(async () => chat.sendMessage('question'))
  const snapshot = chat.transcript.getMessages()[0].contextManifest!
  expect(snapshot).toBe(chat.transcript.getMessages()[1].contextManifest)
  expect(snapshot.stage).toBe('submitted')
  expect(snapshot.resources.map((resource) => resource.label)).toEqual([
    'model-a',
    'Research server',
  ])
  const payload = vi.mocked(streamMCPAgentChat).mock.calls[0][0].request
  expect(payload.llm_name).toBe('model-a')
  expect(payload.mcp_ids).toEqual(['server-a'])
  expect(JSON.stringify(payload)).not.toContain('contextManifest')
  await select(null, {
    selectedApp: null,
    selectedModelId: 'model-b',
    selectedMCPIds: [],
    identity: 'user-a:tenant-a',
  })
  await act(async () => setProductLanguage('en-US'))
  expect(chat.transcript.getMessages()[0].contextManifest).toBe(snapshot)
  expect(snapshot.resources.map((resource) => resource.label)).toEqual([
    'model-a',
    'Research server',
  ])
  await select(null, {
    selectedApp: null,
    selectedModelId: 'model-b',
    selectedMCPIds: [],
    identity: 'user-b:tenant-b',
  })
  expect(chat.transcript.getMessages()).toEqual([])
})

it('captures app bindings before conversation creation and never submits unrelated free selections', async () => {
  const boundApp = {
    ...app,
    llm_id: 'bound-model',
    dataset_ids: ['kb-a'],
    kb_names: ['Bound knowledge'],
  }
  await select(null, {
    selectedApp: boundApp,
    identity: 'user-a',
    selectedModelId: 'unsent-model',
    selectedMCPIds: ['unsent-mcp'],
  })
  const created = deferred<ConversationSession>()
  vi.spyOn(conversationAPI, 'createConversation').mockReturnValue(
    created.promise,
  )
  const completion = vi
    .spyOn(conversationAPI, 'completion')
    .mockResolvedValue(sse(done))
  let pending: ReturnType<typeof chat.sendMessage> = false
  await act(async () => {
    pending = chat.sendMessage('question')
  })
  boundApp.llm_id = 'changed-after-send'
  boundApp.kb_names[0] = 'Changed after send'
  await act(async () => {
    created.resolve(session('actual-thread'))
    await pending
  })
  const snapshot = chat.transcript.getMessages()[0].contextManifest!
  expect(snapshot.scope).toEqual({
    identity: 'user-a',
    threadId: 'actual-thread',
  })
  expect(snapshot).toBe(chat.transcript.getMessages()[1].contextManifest)
  expect(
    snapshot.resources.map((resource) => [resource.label, resource.origin]),
  ).toEqual([
    ['App', 'turn'],
    ['bound-model', 'inherited'],
    ['Bound knowledge', 'inherited'],
  ])
  expect(completion.mock.calls[0][0]).toEqual({
    chat_id: boundApp.id,
    session_id: 'actual-thread',
    messages: [
      {
        id: chat.transcript.getMessages()[0].id,
        role: 'user',
        content: 'question',
        model_identity: { reference: 'bound-model', label: 'bound-model' },
      },
    ],
    quote: true,
  })
  expect(JSON.stringify(completion.mock.calls[0][0])).not.toMatch(
    /unsent|contextManifest/,
  )
})

it.each(['app', 'mcp'] as const)(
  'synchronously revokes %s stream ownership on token A to B to A',
  async (mode) => {
    const original = useAuthStore.getState()
    await act(async () => useAuthStore.setState({ token: 'fixture-a' }))
    const stream = openStream()
    const completion = vi
      .spyOn(conversationAPI, 'completion')
      .mockResolvedValue(stream.response)
    vi.mocked(streamMCPAgentChat).mockImplementation(
      ({ signal }) =>
        new Promise((resolve) => {
          signal.addEventListener(
            'abort',
            () => resolve({ reason: 'aborted' }),
            { once: true },
          )
        }),
    )
    if (mode === 'mcp')
      await select(null, { selectedApp: null, selectedModelId: 'model-a' })
    let pending: ReturnType<typeof chat.sendMessage> = false
    try {
      await act(async () => {
        pending = chat.sendMessage('private old turn')
        await flush()
      })
      const signal =
        mode === 'app'
          ? completion.mock.calls[0][1]?.signal
          : vi.mocked(streamMCPAgentChat).mock.calls[0][0].signal
      await act(async () => useAuthStore.setState({ token: 'fixture-a' }))
      expect(signal?.aborted).toBe(false)
      await act(async () => {
        useAuthStore.setState({ token: 'fixture-b' })
        // The signal is revoked synchronously, without waiting for a React effect.
        expect(signal?.aborted).toBe(true)
        useAuthStore.setState({ token: 'fixture-a' })
        await pending
      })
      expect(
        chat.transcript
          .getMessages()
          .some((message) => message.content.includes('private old turn')),
      ).toBe(false)
      expect(chat.isStreaming).toBe(false)
    } finally {
      await act(async () => useAuthStore.setState(original))
    }
  },
)
