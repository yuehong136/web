import { act, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { chatKeys } from '@/hooks/use-chat-request'
import { llmKeys } from '@/hooks/use-llm-request'
import { setProductLanguage } from '@/locales/i18n'
import { createTranscriptStore } from '@/lib/chat/transcript-store'
import { useHomeStore } from '@/stores/home'
import type { DialogApp } from '@/types/api'
import type { ChatMessage } from '../../types'
import { ChatSection } from '../ChatSection'

// W1：历史载入期间发送会被拒绝，发送按钮要一并禁用；切换应用、技能或模型仍可进行，
// 所以只禁用发送、不锁定范围。流式与发送准备期间仍由 scopeLocked 锁定

interface InputBoxProps {
  scopeLocked?: boolean
  sendBlocked?: boolean
}

let inputBox: InputBoxProps | undefined

// 与 chat-section-citations 相同：@ant-design/x 与代码块渲染器会拉入 Vitest
// 解析不了的样式，这里只关心传给输入框的发送能力
vi.mock('@/components/chat/CodeBlock', () => ({ CodeBlock: () => null }))
vi.mock('@/components/chat/MarkdownCodeBlock', () => ({
  markdownConfig: {},
  getMarkdownStreamingOptions: (isStreaming: boolean) => ({
    hasNextChunk: isStreaming,
  }),
  mergeMarkdownComponents: (components?: object) => components ?? {},
  useMarkdownComponents: (components?: object) => components ?? {},
}))
vi.mock('@/hooks/use-model-provider-request', () => ({
  useDefaultModelReference: () => ({
    reference: '',
    isPending: false,
    isError: false,
  }),
}))
vi.mock('../ChatInputBox', () => ({
  ChatInputBox: (props: InputBoxProps) => {
    inputBox = props
    return null
  },
}))
vi.mock('../SkillPanel', () => ({ SkillPanel: () => null }))
vi.mock('@/components/patterns/chat/chat-scroll-viewport', () => ({
  ChatScrollViewport: ({ children }: { children: ReactNode }) => (
    <div role="log">{children}</div>
  ),
}))

let root: Root
let container: HTMLDivElement
let client: QueryClient

const transcript = createTranscriptStore<ChatMessage>()

const render = (props: {
  isLoadingHistory?: boolean
  isStreaming?: boolean
  isSendPending?: boolean
}) =>
  act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <ChatSection
          transcript={transcript}
          inputValue="下一条草稿"
          onInputChange={() => undefined}
          onSend={() => undefined}
          onStop={() => undefined}
          isStreaming={false}
          {...props}
        />
      </QueryClientProvider>,
    ),
  )

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  // 工作区分栏（react-resizable-panels）挂载时需要 ResizeObserver
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  await setProductLanguage('zh-CN')
  client = new QueryClient()
  client.setQueryData(llmKeys.myLLMs(), {})
  inputBox = undefined
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  client.clear()
  transcript.setMessages([])
  useHomeStore.getState().reset()
  container.remove()
  vi.unstubAllGlobals()
})

it('uses the selected app history title even before a user has spoken', async () => {
  const app = { id: 'app-a', name: '研究助手' } as DialogApp
  const loaded = (
    sessions: { id: string; name?: string; title?: string }[],
  ) => ({
    pages: [{ sessions, hasMore: false }],
    pageParams: [1],
  })
  client.setQueryData(
    chatKeys.conversationsByDialog('app-a'),
    loaded([
      { id: 'other', name: '其他会话' },
      { id: 'saved', name: '  继续研究  ' },
      { id: 'unnamed', name: '  ' },
    ]),
  )
  client.setQueryData(
    chatKeys.conversationsByDialog('app-b'),
    loaded([{ id: 'saved', title: '另一个应用的会话' }]),
  )
  useHomeStore.getState().selectApp(app, 'saved')
  transcript.setMessages([
    { id: 'opening', role: 'assistant', content: '你好', timestamp: '' },
  ])
  const title = () => container.querySelector('h1')?.textContent
  await render({ isLoadingHistory: true })
  expect(title()).toBe('继续研究')
  await render({})
  expect(title()).toBe('继续研究')

  await act(async () => useHomeStore.getState().selectConversation('unnamed'))
  expect(title()).toBe('未命名对话')
  await act(async () =>
    transcript.setMessages([
      { id: 'user', role: 'user', content: '第一个问题', timestamp: '' },
    ]),
  )
  expect(title()).toBe('第一个问题')
  await act(async () =>
    useHomeStore.getState().selectApp({ ...app, id: 'app-b' }, 'saved'),
  )
  expect(title()).toBe('另一个应用的会话')
  await act(async () => useHomeStore.getState().reset())
  expect(title()).toBe('第一个问题')
})

it('blocks send without locking the scope while history loads', async () => {
  await render({ isLoadingHistory: true })
  expect(inputBox).toMatchObject({ sendBlocked: true, scopeLocked: false })

  await render({ isLoadingHistory: false })
  expect(inputBox).toMatchObject({ sendBlocked: false, scopeLocked: false })
})

it('keeps send preparation and streaming on the scope lock', async () => {
  await render({ isSendPending: true })
  expect(inputBox).toMatchObject({ sendBlocked: false, scopeLocked: true })

  await render({ isStreaming: true })
  expect(inputBox).toMatchObject({ sendBlocked: false, scopeLocked: true })
})
