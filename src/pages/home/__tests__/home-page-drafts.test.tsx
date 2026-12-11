import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useAuthStore } from '@/stores/auth'
import { useHomeStore } from '@/stores/home'
import type { UserInfo } from '@/types/api'
import { createTranscriptStore } from '@/lib/chat/transcript-store'
import type { useHomeChat } from '../hooks'
import type { ChatMessage } from '../types'
import { HomePage } from '../HomePage'

interface SectionProps {
  inputValue: string
  onInputChange: (value: string) => void
  onSend: () => void
}

const transcript = createTranscriptStore<ChatMessage>()
let section: SectionProps
let chatOptions: Parameters<typeof useHomeChat>[0]
const sendMessage =
  vi.fn<(input: string, files?: string[]) => Promise<void> | false>()
const startNewChat = vi.fn()

vi.mock('../hooks', () => ({
  useHomeChat: (options: Parameters<typeof useHomeChat>[0]) => {
    chatOptions = options
    return {
      transcript,
      isStreaming: false,
      isLoadingHistory: false,
      isSendPending: false,
      sendMessage,
      stopStreaming: () => undefined,
      startNewChat,
    }
  },
}))

vi.mock('../components/WelcomeSection', () => ({
  WelcomeSection: (props: SectionProps) => {
    section = props
    return null
  },
}))
// The conversation view is fetched on demand; `settled` waits for it.
vi.mock('../components/ChatSection', () => ({
  ChatSection: (props: SectionProps) => {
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
  sendMessage.mockReset()
  startNewChat.mockReset()
  useHomeStore.getState().reset()
  useAuthStore.setState({
    user: { id: 'user-a', tenant_id: 'tenant-a' } as UserInfo,
  })
  host = document.createElement('div')
  root = createRoot(host)
  await act(async () => root.render(<HomePage />))
})

afterEach(async () => {
  await act(async () => root.unmount())
  useAuthStore.setState({ user: null })
  vi.unstubAllGlobals()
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
