import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useAuthStore } from '@/stores/auth'
import { useHomeStore } from '@/stores/home'
import type { UserInfo } from '@/types/api'
import { createTranscriptStore } from '@/lib/chat/transcript-store'
import { setProductLanguage } from '@/locales/i18n'
import type { useHomeChat } from '../hooks'
import type { ChatMessage } from '../types'
import { HomePage } from '../HomePage'

interface SectionProps {
  inputValue: string
  onInputChange: (value: string) => void
  quote: string
  onQuoteChange: (quote: string) => void
  onSend: () => void
}

const transcript = createTranscriptStore<ChatMessage>()
let section: SectionProps
let chatOptions: Parameters<typeof useHomeChat>[0]
const sendMessage =
  vi.fn<(input: string, files?: string[]) => Promise<void> | false>()
const startNewChat = vi.fn()
const retryAnswer = vi.fn()
const caughtError = vi.fn()
let preload: () => void

vi.mock('@/lib/idle', () => ({
  whenSettled: (task: () => void) => {
    preload = task
    return () => undefined
  },
}))

vi.mock('../hooks', () => ({
  useHomeChat: (options: Parameters<typeof useHomeChat>[0]) => {
    chatOptions = options
    return {
      transcript,
      isStreaming: false,
      isLoadingHistory: false,
      isSendPending: false,
      sendMessage,
      retryAnswer,
      stopStreaming: () => undefined,
      startNewChat,
      queue: { items: [] },
    }
  },
}))

vi.mock('../hooks/use-starting-model', () => ({
  useStartingModel: () => undefined,
}))
vi.mock('../components/WelcomeSection', () => ({
  WelcomeSection: (props: SectionProps) => {
    section = props
    return null
  },
}))

let root: Root
let host: HTMLDivElement

const settled = (change: () => unknown) =>
  act(async () => {
    change()
    await vi.dynamicImportSettled()
  })
const type = (value: string) => settled(() => section.onInputChange(value))
const send = () => settled(() => section.onSend())

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  await setProductLanguage('zh-CN')
  sendMessage.mockReset()
  startNewChat.mockReset()
  retryAnswer.mockReset()
  caughtError.mockReset()
  transcript.setMessages([])
  useHomeStore.getState().reset()
  useAuthStore.setState({
    user: { id: 'user-a', tenant_id: 'tenant-a' } as UserInfo,
  })
  host = document.createElement('div')
  root = createRoot(host, { onCaughtError: caughtError })
  await act(async () =>
    root.render(
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>,
    ),
  )
})

afterEach(async () => {
  await act(async () => root.unmount())
  vi.doUnmock('../components/ChatSection')
  useAuthStore.setState({ user: null })
  vi.unstubAllGlobals()
})

it('recovers a failed conversation import without resending the accepted message', async () => {
  const failedImport = vi.fn(() => {
    throw new Error('failed to fetch private chunk')
  })
  vi.doMock('../components/ChatSection', failedImport)
  await settled(preload)
  expect(failedImport).toHaveBeenCalledOnce()
  expect(caughtError).not.toHaveBeenCalled()
  expect(host.querySelector('output')).toBeNull()

  sendMessage.mockImplementation((input) => {
    transcript.setMessages([
      { id: 'user', role: 'user', content: input, timestamp: '' },
    ])
    return Promise.resolve()
  })
  // Typing is a second chance, well before the message is sent.
  await type('已接收的问题')
  expect(failedImport).toHaveBeenCalledTimes(2)
  await send()
  await vi.dynamicImportSettled()
  const retry = host.querySelector('output button')
  expect(retry?.textContent).toBe('重试')
  expect(host.textContent).not.toContain('private chunk')

  vi.doMock('../components/ChatSection', () => ({
    ChatSection: (props: SectionProps & { transcript: typeof transcript }) => {
      section = props
      return (
        <p>
          {props.transcript
            .getMessages()
            .map(({ content }) => content)
            .join(' ')}
        </p>
      )
    },
  }))
  await act(async () =>
    transcript.setMessages((messages) => [
      ...messages,
      { id: 'reply', role: 'assistant', content: '后台已回答', timestamp: '' },
    ]),
  )
  await settled(() => (retry as HTMLButtonElement).click())
  expect(host.querySelector('p')?.textContent).toBe('已接收的问题 后台已回答')
  expect(section.inputValue).toBe('')
  expect(sendMessage).toHaveBeenCalledOnce()
  expect(retryAnswer).not.toHaveBeenCalled()
})

it('keeps the draft when the send is rejected', async () => {
  sendMessage.mockReturnValue(false)
  await type('请保留我')
  await send()

  // No app is selected, so the turn carries the (empty) attachment ids.
  expect(sendMessage).toHaveBeenCalledWith('请保留我', [])
  expect(section.inputValue).toBe('请保留我')
})

it('clears only the draft that was accepted', async () => {
  sendMessage.mockReturnValue(Promise.resolve())
  await type('第一条')
  await send()

  expect(section.inputValue).toBe('')
})

it('sends the quote in front of the question, and only then lets go of it', async () => {
  sendMessage.mockReturnValue(false)
  await settled(() => section.onQuoteChange('第一行\n第二行'))
  await type('为什么？')
  await send()
  expect(sendMessage).toHaveBeenLastCalledWith(
    '> 第一行\n> 第二行\n\n为什么？',
    [],
  )
  expect(section.quote).toBe('第一行\n第二行')

  sendMessage.mockReturnValue(Promise.resolve())
  await send()
  expect(section.quote).toBe('')
  await type('下一条')
  await send()
  expect(sendMessage).toHaveBeenLastCalledWith('下一条', [])
})

it('carries the next draft over when the new conversation gets its id', async () => {
  sendMessage.mockReturnValue(Promise.resolve())
  await type('新会话第一条')
  await send()
  await type('准备期间写下的下一条')

  await act(async () => chatOptions.onConversationIdChange?.('conversation-1'))

  expect(useHomeStore.getState().selectedConversationId).toBe('conversation-1')
  expect(section.inputValue).toBe('准备期间写下的下一条')
})

it('shows each conversation its own draft', async () => {
  await type('写给新会话')
  await settled(() =>
    useHomeStore.getState().selectConversation('conversation-b'),
  )

  expect(section.inputValue).toBe('')

  await act(async () => useHomeStore.getState().selectConversation(null))

  expect(section.inputValue).toBe('写给新会话')
})

it('starts a new model chat on every "new chat" request, not on mount', async () => {
  // A model chat has no conversation id to clear, so the request count is
  // what reaches Home (shortcut, palette, rail and panel button alike).
  expect(startNewChat).not.toHaveBeenCalled()
  await act(async () => useHomeStore.getState().startNewConversation())
  expect(startNewChat).toHaveBeenCalledOnce()
  await act(async () => useHomeStore.getState().startNewConversation())
  expect(startNewChat).toHaveBeenCalledTimes(2)
})
