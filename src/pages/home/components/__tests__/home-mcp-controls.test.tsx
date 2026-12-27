import { act, useEffect, useState, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { stubChatDOM } from '@/components/chat/__tests__/chat-dom'
import { conversationAPI } from '@/api/conversation'
import { uploadConfig } from '@/config/chat'
import { toast } from '@/lib/toast'
import { setProductLanguage } from '@/locales/i18n'
import { useAuthStore } from '@/stores/auth'
import { useHomeStore } from '@/stores/home'
import type { DialogApp, UserInfo } from '@/types/api'
import {
  HomeAttachmentsContext,
  useHomeAttachments,
  type HomeAttachments,
} from '../../hooks/use-home-attachments'
import { useHomeChatOptions } from '../../hooks/use-home-chat-options'
import type { HomeLocalThread } from '../../session/home-session'
import { HomeComposer } from '../home-composer'
import { HomeThreadActions, LocalThreadCards } from '../local-threads'
import { HomeFrame } from './home-frame'

vi.mock('@/hooks/use-model-provider-request', () => ({
  useDefaultModelReference: () => ({
    reference: 'model-a',
    isPending: false,
    isError: false,
  }),
}))
vi.mock('@/hooks/use-llm-request', () => ({
  useFetchMyLLMs: () => ({
    myLLMs: {},
    isLoading: false,
    isPending: false,
    isError: false,
  }),
}))
vi.mock('@/hooks/use-chat-request', () => ({
  useFetchConversationsByDialog: () => ({ conversations: [] }),
}))
vi.mock('../SkillPanel', () => ({ SkillPanel: () => null }))
vi.mock('@/components/chat/ChatModelSelector', () => ({
  ChatModelSelector: () => null,
}))

let root: Root
let container: HTMLDivElement
let attachments: HomeAttachments

function Tray({
  enabled,
  children,
}: {
  enabled: boolean
  children: ReactNode
}) {
  const tray = useHomeAttachments(enabled, null)
  useEffect(() => {
    attachments = tray
  }, [tray])
  return (
    <HomeAttachmentsContext.Provider value={tray}>
      {children}
    </HomeAttachmentsContext.Provider>
  )
}

function Composer({ enabled = true }: { enabled?: boolean }) {
  const [value, onChange] = useState('')
  return (
    <Tray enabled={enabled}>
      <HomeComposer
        value={value}
        onChange={onChange}
        onSend={() => undefined}
        request={{ phase: 'idle' }}
        placement="welcome"
      />
    </Tray>
  )
}

const render = (node: ReactNode) =>
  act(async () => root.render(<HomeFrame>{node}</HomeFrame>))
const byLabel = (label: string) =>
  document.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)

const thread = (id: string, title: string): HomeLocalThread => ({
  id,
  title,
  updatedAt: Date.now(),
  messages: [
    { id: `${id}-q`, role: 'user', content: title, timestamp: '' },
    { id: `${id}-a`, role: 'assistant', content: 'answer', timestamp: '' },
  ],
})

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  stubChatDOM()
  await setProductLanguage('en-US')
  useHomeStore.getState().reset()
  useHomeStore.getState().setSelectedModelId('model-a')
  useHomeChatOptions.setState({ fullWidth: false })
  useAuthStore.setState({
    user: { id: 'user-a', tenant_id: 'tenant-a' } as UserInfo,
  })
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  useHomeStore.getState().reset()
  useAuthStore.setState({ user: null })
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('offers attachments and MCP call options on model and MCP turns', async () => {
  await render(<Composer />)
  const paperclip = byLabel('Add attachment')!
  expect(paperclip).toBeTruthy()
  // MCP options appear once an MCP service is in scope.
  expect(byLabel('Connector call settings')).toBeNull()
  await act(async () =>
    useHomeStore.getState().selectSkill({
      id: 'server-a',
      name: 'Research server',
      server_type: 'sse',
      url: 'https://fixture.invalid',
    }),
  )
  await act(async () => vi.dynamicImportSettled())
  expect(byLabel('Connector call settings')).toBeTruthy()

  await act(async () => paperclip.click())
  await act(async () => vi.dynamicImportSettled())
  expect(paperclip.getAttribute('aria-pressed')).toBe('true')
  expect(
    container.querySelector('section[aria-label="Attachments"]'),
  ).toBeTruthy()
  expect(container.querySelector('input[type="file"]')).toBeTruthy()
  await act(async () => byLabel('Close attachments')!.click())
  expect(container.querySelector('[data-prompt-attachments]')).toBeNull()
})

it('hides attachments while an app answers', async () => {
  await act(async () =>
    useHomeStore
      .getState()
      .selectApp({ id: 'dialog-1', name: 'App' } as DialogApp),
  )
  await render(<Composer enabled={false} />)
  expect(byLabel('Add attachment')).toBeNull()
  expect(byLabel('Connector call settings')).toBeNull()
})

it('refuses files over the size limit before uploading', async () => {
  const error = vi.spyOn(toast, 'error').mockImplementation(() => 1)
  await render(<Composer />)
  const big = new File(['x'], 'huge.pdf', { type: 'application/pdf' })
  Object.defineProperty(big, 'size', { value: uploadConfig.maxSize + 1 })
  await act(async () => attachments.add(big))
  expect(error).toHaveBeenCalledWith('File huge.pdf exceeds the size limit')
  expect(attachments.files).toEqual([])
})

const mockUploads = () => {
  vi.spyOn(toast, 'success').mockImplementation(() => 1)
  return vi
    .spyOn(conversationAPI, 'uploadInfo')
    .mockImplementation(async (file) => ({
      id: 'id-' + file.name,
      name: file.name,
      created_at: 1,
      created_by: 'fixture',
      extension: 'pdf',
      mime_type: 'application/pdf',
      size: file.size,
      preview_url: 'unneeded',
    }))
}

it('counts pending uploads across batched paste and drop, then clears them on account change', async () => {
  const upload = mockUploads()
  const error = vi.spyOn(toast, 'error').mockImplementation(() => 1)
  await render(<Composer />)
  const files = Array.from(
    { length: uploadConfig.maxCount + 2 },
    (_, i) => new File(['x'], i + '.pdf'),
  )
  await act(async () => {
    attachments.addPasted(files.slice(0, 2) as unknown as FileList)
    attachments.addPasted(files.slice(2) as unknown as FileList)
  })
  expect(upload).toHaveBeenCalledTimes(uploadConfig.maxCount)
  expect(attachments.files).toHaveLength(uploadConfig.maxCount)
  expect(error).toHaveBeenCalledOnce()
  expect(attachments.readyFiles()[0]).toEqual({ id: 'id-0.pdf', name: '0.pdf' })
  await act(async () => useAuthStore.setState({ user: null }))
  expect(attachments.readyFiles()).toEqual([])
  expect(attachments.open).toBe(false)
})

it('holds the draft until failed uploads are retried or removed even with a closed tray', async () => {
  mockUploads().mockRejectedValueOnce(new Error('failed'))
  await render(<Composer />)
  await act(async () => {
    await attachments.add(new File(['x'], 'Bad.pdf'))
    await attachments.add(new File(['x'], 'Good.pdf'))
  })
  const state = () =>
    container
      .querySelector('[data-composer-state]')
      ?.getAttribute('data-composer-state')
  expect(state()).toBe('blocked')
  const hint = container.querySelector<HTMLButtonElement>(
    '.chat-composer-hint button',
  )!
  await act(async () => hint.click())
  await act(async () => vi.dynamicImportSettled())
  expect(document.activeElement).toBe(byLabel('Retry Bad.pdf'))
  await act(async () => byLabel('Retry Bad.pdf')!.click())
  expect(attachments.readyFiles()).toHaveLength(2)
  expect(state()).toBe('ready')
})

it('reopens this visit’s chats from the header and the new chat page', async () => {
  const onOpen = vi.fn()
  const onNewChat = vi.fn()
  await render(
    <HomeThreadActions
      threads={[thread('t-1', 'Earlier question')]}
      onOpen={onOpen}
      onNewChat={onNewChat}
    />,
  )
  await act(async () => byLabel('New chat')!.click())
  expect(onNewChat).toHaveBeenCalledOnce()

  await act(async () => byLabel('Earlier chats')!.click())
  const item = [...document.querySelectorAll('[role="menuitem"]')].find(
    (node) => node.textContent?.includes('Earlier question'),
  ) as HTMLElement
  await act(async () => item.click())
  expect(onOpen).toHaveBeenCalledWith('t-1')

  const width = byLabel('Full width')!
  expect(width.getAttribute('aria-pressed')).toBe('false')
  await act(async () => width.click())
  expect(useHomeChatOptions.getState().fullWidth).toBe(true)
  expect(width.getAttribute('aria-pressed')).toBe('true')

  await render(
    <LocalThreadCards
      threads={[thread('t-2', 'Card question')]}
      onOpen={onOpen}
    />,
  )
  expect(container.textContent).toContain('Earlier in this visit')
  expect(container.textContent).toContain('2 messages')
  const open = [...container.querySelectorAll('button')].find((button) =>
    button.textContent?.includes('Card question'),
  )!
  await act(async () => open.click())
  expect(onOpen).toHaveBeenLastCalledWith('t-2')
})
