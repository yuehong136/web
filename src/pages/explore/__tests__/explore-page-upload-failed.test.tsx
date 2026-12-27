import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { setProductLanguage } from '@/locales/i18n'
import { stubChatDOM } from '@/components/chat/__tests__/chat-dom'
import type { DialogApp } from '@/types/api'

const app = {
  id: 'app-1',
  name: 'Field notes',
  description: '',
  icon: '',
  status: '1',
  llm_id: '',
  prompt_config: { prologue: '' },
} as unknown as DialogApp

const page = vi.hoisted(() => ({
  apps: { data: [] as unknown[], isLoading: false, error: null },
  models: { myLLMs: {}, modelRequest: { loading: false, error: null } },
  settings: {
    settings: { llmId: '', tavilyApiKey: '' },
    loading: false,
    saving: false,
    saveSettings: () => undefined,
  },
  knowledge: { knowledgeBases: [], loadKnowledgeBases: () => undefined },
  rerank: [],
  conversations: {
    conversations: [],
    isLoading: false,
    isError: false,
    error: null,
    refetch: () => undefined,
    paging: {
      hasMore: false,
      loading: false,
      failed: false,
      onLoadMore: () => undefined,
    },
  },
  failed: true,
  streaming: false,
  queued: [] as string[],
  send: vi.fn<(message: string) => false>(() => false),
}))
page.apps.data = [app]

vi.mock('@/hooks/use-model-selector-request', () => ({
  useModelSelectorRequest: () => page.models,
}))
vi.mock('@/hooks/use-dialog-apps', () => ({
  useDialogApps: () => page.apps,
  useDialogAppById: () => ({ app: undefined, error: null }),
}))
vi.mock('@/hooks/use-chat-settings', () => ({
  useChatSettings: () => page.settings,
  useKnowledgeBases: () => page.knowledge,
  useRerankModels: () => page.rerank,
}))
vi.mock('@/hooks/use-chat-upload', () => ({
  useChatUpload: () => ({
    files: page.failed
      ? [{ uid: 'f', name: 'notes.pdf', status: 'error', size: 3 }]
      : [],
    uploading: false,
    upload: vi.fn(),
    removeFile: vi.fn(),
    clearFiles: vi.fn(),
    getUploadedFiles: () => [],
    hasError: page.failed,
    retry: vi.fn(),
  }),
}))
vi.mock('../hooks/use-dialog-conversations', () => ({
  useDialogConversations: () => page.conversations,
}))
vi.mock('@/pages/explore/hooks/use-explore-conversation', async () => {
  const { createTranscriptStore } = await import('@/lib/chat/transcript-store')
  const { createMessageQueue } = await import('@/lib/chat/message-queue')
  const transcript = createTranscriptStore([])
  return {
    useExploreConversation: () => ({
      transcript,
      selectedConversationDetail: null,
      setSelectedConversationDetail: vi.fn(),
      activeConversationKey: undefined,
      isStreaming: page.streaming,
      ended: null,
      queue: Object.assign(createMessageQueue(), {
        add: (text: string) => page.queued.push(text),
      }),
      isLoadingConversation: false,
      captureSession: () => () => true,
      resetConversation: vi.fn(),
      fetchConversationDetail: vi.fn(),
      abortChat: vi.fn(),
    }),
  }
})
vi.mock('@/pages/explore/hooks/use-explore-send', () => ({
  useExploreSend: () => page.send,
}))
vi.mock('@/components/chat/ChatSettingsPanel', () => ({
  ChatSettingsPanel: () => null,
  defaultChatSettings: {},
}))
vi.mock('../components/explore-sidebar', () => ({ ExploreSidebar: () => null }))
vi.mock('../components/explore-thread', () => ({ ExploreThread: () => null }))
vi.mock('../components/explore-chat-answer', () => ({
  ExploreChatAnswer: () => null,
}))
vi.mock('@/components/patterns/chat/prompt-input-attachments', () => ({
  PromptInputAttachments: () => <div data-tray />,
}))

const { ExplorePage } = await import('../ExplorePage')

const NOTICE = 'Retry or remove failed uploads before sending.'
let root: Root
let host: HTMLDivElement
const client = new QueryClient()
const show = () =>
  act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <ExplorePage />
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  )
const field = () => host.querySelector<HTMLTextAreaElement>('textarea')!
const ask = async (text: string) => {
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      'value',
    )!.set!.call(field(), text)
    field().dispatchEvent(new Event('input', { bubbles: true }))
  })
  await act(
    async () =>
      void field().dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'Enter',
          bubbles: true,
          cancelable: true,
        }),
      ),
  )
}

beforeEach(async () => {
  stubChatDOM()
  await setProductLanguage('en-US')
  Object.assign(page, { failed: true, streaming: false, queued: [] })
  page.send.mockClear()
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await show()
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.unstubAllGlobals()
})

it('holds the question back until the failed file is retried or removed', async () => {
  await ask('What does the file say?')
  expect(page.send).not.toHaveBeenCalled()
  expect(field().value).toBe('What does the file say?')

  // The list of files is closed: the notice leads back to it.
  const notice = [...host.querySelectorAll('button')].find(
    (item) => item.textContent === NOTICE,
  )!
  expect(host.querySelector('[data-tray]')).toBeNull()
  await act(async () => notice.click())
  expect(host.querySelector('[data-tray]')).not.toBeNull()
  expect(host.querySelector('output')?.textContent).toBe(NOTICE)

  page.failed = false
  await show()
  expect(host.textContent).not.toContain(NOTICE)
  await ask('What does the file say?')
  expect(page.send).toHaveBeenCalledExactlyOnceWith('What does the file say?')
})

it('does not queue a question without its failed file either', async () => {
  page.streaming = true
  await show()
  await ask('And then?')
  expect(page.queued).toEqual([])
  expect(field().value).toBe('And then?')

  page.failed = false
  await show()
  await ask('And then?')
  expect(page.queued).toEqual(['And then?'])
})
