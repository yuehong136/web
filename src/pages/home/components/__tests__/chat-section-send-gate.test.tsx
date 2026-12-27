import { act, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { dialogAPI } from '@/api/dialog'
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

const render = (
  props: Partial<Parameters<typeof ChatSection>[0]>,
  address = '/home',
) =>
  act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter key={address} initialEntries={[address]}>
          <ChatSection
            transcript={transcript}
            inputValue="下一条草稿"
            onInputChange={() => undefined}
            onSend={() => undefined}
            onStop={() => undefined}
            isStreaming={false}
            {...props}
          />
        </MemoryRouter>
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
  useHomeStore.getState().selectApp(app)
  transcript.setMessages([
    { id: 'opening', role: 'assistant', content: '你好', timestamp: '' },
  ])
  const title = () => container.querySelector('h1')?.textContent
  await render({ isLoadingHistory: true }, '/home/app-a/saved')
  expect(title()).toBe('继续研究')
  await render({}, '/home/app-a/saved')
  expect(title()).toBe('继续研究')

  // Its name is not known yet: neither the page title nor "untitled" is.
  await render({ isLoadingHistory: true }, '/home/app-a/unnamed')
  expect(title()).toBe('正在打开对话…')
  await render({}, '/home/app-a/unnamed')
  expect(title()).toBe('未命名对话')
  await act(async () =>
    transcript.setMessages([
      { id: 'user', role: 'user', content: '第一个问题', timestamp: '' },
    ]),
  )
  expect(title()).toBe('第一个问题')
  await act(async () =>
    useHomeStore.getState().selectApp({ ...app, id: 'app-b' }),
  )
  await render({}, '/home/app-b/saved')
  expect(title()).toBe('另一个应用的会话')
  await render({}, '/home')
  expect(title()).toBe('第一个问题')
})

it('says that no answer has been saved yet, and reads again on request', async () => {
  useHomeStore.getState().selectApp({ id: 'app-a', name: 'A' } as DialogApp)
  client.setQueryData(chatKeys.conversationsByDialog('app-a'), {
    pages: [{ sessions: [{ id: 'saved', name: 'A' }], hasMore: false }],
    pageParams: [1],
  })
  const onReload = vi.fn()
  const opened = { currentConversationId: 'saved', onReload }
  const note = () => container.querySelector('[data-conversation-unsaved]')
  await render({ ...opened, isLoadingHistory: true }, '/home/app-a/saved')
  expect(note()).toBeNull()
  // The first question is on its way.
  await render({ ...opened, isSendPending: true }, '/home/app-a/saved')
  expect(note()).toBeNull()
  await render(opened, '/home/app-a/saved')
  await act(async () => note()!.querySelector('button')!.click())
  expect(onReload).toHaveBeenCalledOnce()

  await act(async () =>
    transcript.setMessages([
      { id: 'user', role: 'user', content: '第一个问题', timestamp: '' },
    ]),
  )
  expect(note()).toBeNull()
})

it('waits for the app of the address before it sends', async () => {
  vi.spyOn(dialogAPI, 'list').mockReturnValue(new Promise(() => undefined))
  await render({}, '/home/app-c/saved')
  expect(inputBox).toMatchObject({ sendBlocked: true, scopeLocked: false })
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
