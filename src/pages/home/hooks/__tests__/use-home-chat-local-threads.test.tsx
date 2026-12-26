import { act, useEffect } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createInitialAgentTimelineState } from '@/lib/streaming'
import { toast } from '@/lib/toast'
import { useAuthStore } from '@/stores/auth'
import { setProductLanguage } from '@/locales/i18n'
import type { DialogApp } from '@/types/api'
import { streamMCPAgentChat } from '../../utils/mcp-agent-stream'
import { resetHomeSession } from '../../session/home-session'
import { useHomeChat } from '../useHomeChat'
import { sse } from './stream-fixtures'
import {
  MCP_TIMEOUT_MAX,
  MCP_TIMEOUT_MIN,
  clampMcpTimeout,
  useHomeChatOptions,
} from '../use-home-chat-options'

vi.mock('../../utils/mcp-agent-stream', () => ({
  streamMCPAgentChat: vi.fn(),
}))

type ChatOptions = Parameters<typeof useHomeChat>[0]
const modelMode: ChatOptions = {
  selectedMCPIds: ['server-a'],
  selectedMCPServers: [
    {
      id: 'server-a',
      name: 'Research server',
      server_type: 'sse',
      url: 'https://fixture.invalid',
    },
  ],
  selectedModelId: 'model-a',
  selectedApp: null,
  selectedConversationId: null,
  identity: 'user-a:tenant-a',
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

const render = (options: Partial<ChatOptions> = {}) =>
  act(async () =>
    root.render(
      <QueryClientProvider client={queryClient}>
        <Surface {...modelMode} {...options} />
      </QueryClientProvider>,
    ),
  )

/** Each turn answers "re: <question>" and completes. */
const answerEveryTurn = () =>
  vi
    .mocked(streamMCPAgentChat)
    .mockImplementation(async ({ request, onState }) => {
      onState({
        ...createInitialAgentTimelineState(),
        answer: `re: ${request.messages.at(-1)?.content}`,
        final: true,
      })
      return { reason: 'eof' }
    })

const ask = (
  question: string,
  files?: Parameters<typeof chat.sendMessage>[1],
) =>
  act(async () => {
    await chat.sendMessage(question, files)
  })

const contents = () =>
  chat.transcript.getMessages().map((message) => message.content)

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  await setProductLanguage('en-US')
  queryClient = new QueryClient()
  vi.mocked(streamMCPAgentChat).mockReset()
  vi.spyOn(toast, 'error').mockImplementation(() => 1)
  useHomeChatOptions.setState({ mcpTimeout: MCP_TIMEOUT_MAX })
  useHomeChatOptions.setState({ verboseToolUse: true })
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  await render()
})

afterEach(async () => {
  await act(async () => root.unmount())
  resetHomeSession()
  container.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('sends attachment ids and the MCP call options with model and MCP turns', async () => {
  answerEveryTurn()
  act(() => {
    useHomeChatOptions.getState().setMcpTimeout(1500)
    useHomeChatOptions.getState().setVerboseToolUse(false)
  })
  const files = [
    { id: 'file-1', name: 'Draft.pdf' },
    { id: 'file-2', name: 'Forecast.png' },
  ]
  await ask('question', files)
  const request = vi.mocked(streamMCPAgentChat).mock.calls[0][0].request
  expect(request.files).toEqual(['file-1', 'file-2'])
  expect(JSON.stringify(request)).not.toMatch(
    /Draft\.pdf|Forecast\.png|contextManifest/,
  )
  files[0].name = 'renamed'
  const [question, answer] = chat.transcript.getMessages()
  expect(question.contextManifest).toBe(answer.contextManifest)
  expect(
    answer.contextManifest?.resources.filter(
      (resource) => resource.kind === 'file',
    ),
  ).toEqual([
    {
      id: 'file-1',
      label: 'Draft.pdf',
      availability: 'ready',
      kind: 'file',
      origin: 'turn',
    },
    {
      id: 'file-2',
      label: 'Forecast.png',
      availability: 'ready',
      kind: 'file',
      origin: 'turn',
    },
  ])
  expect(request.mcp_timeout).toBe(1500)
  expect(request.verbose_tool_use).toBe(false)
  expect(request.mcp_ids).toEqual(['server-a'])
  expect(request.structured_output).toBe(true)
})

it('retries with the original upload IDs only when the model and connector set still match', async () => {
  const stream = answerEveryTurn()
  const files = [
    { id: 'a', name: 'Draft.pdf' },
    { id: 'b', name: 'Notes.txt' },
  ]
  await render({ selectedMCPIds: ['a', 'b'] })
  await ask('read files', files)
  const answer = chat.transcript.getMessages().at(-1)!
  for (const change of [
    { selectedModelId: 'other', selectedMCPIds: ['a', 'b'] },
    { selectedMCPIds: ['a', 'other'] },
    { selectedMCPIds: [] },
  ]) {
    await render(change)
    expect(chat.retryAnswer(answer.id)).toBe(false)
    expect(chat.transcript.getMessages().at(-1)).toBe(answer)
    expect(stream).toHaveBeenCalledOnce()
    expect(toast.error).toHaveBeenCalledWith(
      expect.stringContaining('original model'),
    )
  }
  await render({ selectedMCPIds: ['b', 'a'] })
  await act(async () => {
    expect(chat.retryAnswer(answer.id)).toBe(true)
  })
  expect(stream).toHaveBeenCalledTimes(2)
  expect(stream.mock.calls[1][0].request.files).toEqual(['a', 'b'])
  expect(contents()).toEqual(['read files', 're: read files'])
})

it('keeps the MCP timeout inside the range the endpoint accepts', () => {
  expect(clampMcpTimeout(5)).toBe(MCP_TIMEOUT_MIN)
  expect(clampMcpTimeout(99_999)).toBe(MCP_TIMEOUT_MAX)
  expect(clampMcpTimeout(1234.4)).toBe(1234)
  expect(clampMcpTimeout(Number.NaN)).toBe(MCP_TIMEOUT_MAX)
})

it('sets a conversation aside on new chat and reopens it with its history', async () => {
  answerEveryTurn()
  await ask('first question')
  expect(chat.localThreads).toEqual([])
  await act(async () => chat.startNewChat())
  expect(chat.transcript.getMessages()).toEqual([])
  expect(chat.localThreads.map((thread) => thread.title)).toEqual([
    'first question',
  ])

  await ask('second question')
  const first = chat.localThreads[0].id
  await act(async () => chat.openLocalThread(first))
  // The shown conversation swaps places with the reopened one.
  expect(contents()).toEqual(['first question', 're: first question'])
  expect(chat.localThreads.map((thread) => thread.title)).toEqual([
    'second question',
  ])

  // A follow-up carries the reopened conversation's history.
  await ask('follow-up')
  const followUp = vi.mocked(streamMCPAgentChat).mock.calls.at(-1)![0].request
  expect(followUp.messages.map((message) => message.content)).toEqual([
    'first question',
    're: first question',
    'follow-up',
  ])
})

it('settles a running answer as stopped when its conversation is set aside', async () => {
  let release: (() => void) | undefined
  vi.mocked(streamMCPAgentChat).mockImplementation(
    ({ onState, signal }) =>
      new Promise((resolve) => {
        onState({ ...createInitialAgentTimelineState(), answer: 'partial' })
        release = () => resolve({ reason: 'eof' })
        signal.addEventListener('abort', () => resolve({ reason: 'aborted' }))
      }),
  )
  let pending: ReturnType<typeof chat.sendMessage> = false
  await act(async () => {
    pending = chat.sendMessage('long question')
  })
  expect(chat.isStreaming).toBe(true)
  await act(async () => {
    chat.startNewChat()
    await pending
  })
  release?.()
  expect(chat.isStreaming).toBe(false)
  const [kept] = chat.localThreads
  const answer = kept.messages.at(-1)!
  expect(answer.content).toBe('partial')
  expect(answer.isStreaming).toBe(false)
  expect(answer.status?.kind).toBe('stopped')
})

it('drops this visit’s conversations when the identity changes', async () => {
  answerEveryTurn()
  await ask('private question')
  await act(async () => chat.startNewChat())
  expect(chat.localThreads).toHaveLength(1)
  await render({ identity: 'user-b:tenant-b' })
  expect(chat.localThreads).toEqual([])
})

it('keeps app conversations out of the local list', async () => {
  answerEveryTurn()
  await render({
    selectedApp: { id: 'dialog-1', name: 'App' } as DialogApp,
    selectedMCPIds: [],
    selectedMCPServers: [],
  })
  await act(async () => chat.startNewChat())
  expect(chat.localThreads).toEqual([])
  expect(streamMCPAgentChat).not.toHaveBeenCalled()
})

it('does not reopen a prior visit after leaving and returning to the same identity', async () => {
  answerEveryTurn()
  await ask('private')
  await act(async () => chat.startNewChat())
  const [thread] = chat.localThreads
  await render({ identity: 'other:tenant' })
  await render()
  expect(chat.localThreads).toEqual([])
  await act(async () => chat.openLocalThread(thread.id))
  expect(contents()).toEqual([])
})

it('revokes saved local turns on a batched auth transition without putting the token in the key', async () => {
  const original = useAuthStore.getState()
  try {
    answerEveryTurn()
    await ask('private')
    await act(async () => chat.startNewChat())
    expect(chat.localThreads).toHaveLength(1)
    await act(async () => {
      useAuthStore.setState({ token: 'fixture-other' })
      useAuthStore.setState(original)
    })
    expect(chat.localThreads).toEqual([])
  } finally {
    await act(async () => useAuthStore.setState(original))
  }
})

it('keeps only the call identity and outcome when this turn opted out of tool details', async () => {
  const transport = await vi.importActual<
    typeof import('../../utils/mcp-agent-stream')
  >('../../utils/mcp-agent-stream')
  vi.mocked(streamMCPAgentChat).mockImplementation(transport.streamMCPAgentChat)
  const call = { tool_name: 'lookup', call_id: 'real-call' }
  const fetchMock = vi.fn(async () =>
    sse(
      {
        data: {
          type: 'tool_call',
          content: { ...call, arguments: { city: 'details-private' } },
        },
      },
      {
        data: {
          type: 'tool_result',
          content: { ...call, result: 'details-private', success: true },
        },
      },
      { data: { type: 'text', content: 'OK' } },
      { data: true },
    ),
  )
  vi.stubGlobal('fetch', fetchMock)
  useHomeChatOptions.getState().setVerboseToolUse(false)
  await ask('question')
  expect(fetchMock).toHaveBeenCalledOnce()
  const [step] = chat.transcript.getMessages().at(-1)!.timelineNodes!
  expect(step).toMatchObject({
    status: 'success',
    metadata: { toolName: 'lookup', callId: 'real-call' },
  })
  expect(JSON.stringify(step)).not.toContain('details-private')
  await act(async () => chat.startNewChat())
  useHomeChatOptions.getState().setVerboseToolUse(true)
  await act(async () => chat.openLocalThread(chat.localThreads[0].id))
  expect(JSON.stringify(chat.transcript.getMessages())).not.toContain(
    'details-private',
  )
  expect(contents()).toEqual(['question', 'OK'])
  expect(fetchMock).toHaveBeenCalledOnce()
})
