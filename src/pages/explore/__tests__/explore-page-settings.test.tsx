import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { RouterProvider } from 'react-router/dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { setProductLanguage } from '@/locales/i18n'
import { stubChatDOM } from '@/components/chat/__tests__/chat-dom'
import { dialogAPI } from '@/api/dialog'
import { depthStorageKey } from '@/lib/chat/retrieval-depth'
import { useAuthStore } from '@/stores/auth'
import type { DialogApp, UserInfo } from '@/types/api'
import { createExploreRouter } from './explore-router'
import { useSettingsDrafts } from '../settings-drafts'

const app = (id: string, name: string) =>
  ({
    id,
    name,
    description: '',
    icon: '',
    status: '1',
    kb_ids: [],
    prompt_config: { system: 'Be brief.', prologue: 'Hi', quote: true },
    llm_setting: {},
  }) as unknown as DialogApp

const sent = vi.hoisted(() => ({
  settings: {} as { name?: string; quote?: boolean },
}))
const stable = vi.hoisted(() => ({
  apps: { data: [] as unknown[], isLoading: false, error: null },
  models: { myLLMs: {}, modelRequest: { loading: false, error: null } },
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
}))
stable.apps.data = [app('app-1', 'Finance'), app('app-2', 'People')]

vi.mock('@/api/dialog', () => ({
  dialogAPI: { getDetail: vi.fn(), updateChat: vi.fn() },
}))
vi.mock('@/lib/toast', () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}))
vi.mock('@/hooks/use-model-selector-request', () => ({
  useModelSelectorRequest: () => stable.models,
}))
vi.mock('@/hooks/use-llm-request', () => ({
  useFetchMyLLMs: () => ({ myLLMs: {} }),
}))
vi.mock('@/hooks/use-dialog-apps', async (original) => ({
  ...(await original<typeof import('@/hooks/use-dialog-apps')>()),
  useDialogApps: () => stable.apps,
  useDialogAppById: (id: string | null) => ({
    app: (stable.apps.data as DialogApp[]).find((item) => item.id === id),
    error: null,
  }),
}))
vi.mock('@/hooks/use-chat-upload', () => ({
  useChatUpload: () => ({
    files: [],
    uploading: false,
    upload: vi.fn(),
    removeFile: vi.fn(),
    clearFiles: vi.fn(),
    getUploadedFiles: () => [],
    hasError: false,
    retry: vi.fn(),
  }),
}))
vi.mock('../hooks/use-dialog-conversations', () => ({
  useDialogConversations: () => stable.conversations,
}))
vi.mock('@/pages/explore/hooks/use-explore-conversation', async () => {
  const { createTranscriptStore } = await import('@/lib/chat/transcript-store')
  const { createMessageQueue } = await import('@/lib/chat/message-queue')
  const transcript = createTranscriptStore([])
  const queue = createMessageQueue()
  return {
    useExploreConversation: () => ({
      transcript,
      selectedConversationDetail: null,
      setSelectedConversationDetail: vi.fn(),
      activeConversationKey: undefined,
      isStreaming: false,
      ended: null,
      queue,
      isLoadingConversation: false,
      captureSession: () => () => true,
      resetConversation: vi.fn(),
      fetchConversationDetail: vi.fn(),
      abortChat: vi.fn(),
    }),
  }
})
vi.mock('@/pages/explore/hooks/use-explore-send', () => ({
  useExploreSend: ({ settings }: { settings: typeof sent.settings }) => {
    sent.settings = settings
    return () => false
  },
}))
vi.mock('../components/explore-sidebar', () => ({
  ExploreSidebar: () => null,
}))
// The thread and attachment list pull antd-x code blocks Vitest cannot load.
vi.mock('../components/explore-thread', () => ({ ExploreThread: () => null }))
vi.mock('@/components/patterns/chat/prompt-input-attachments', () => ({
  PromptInputAttachments: () => null,
}))
// Selectors with requests of their own; the settings under test are text.
vi.mock('@/components/knowledge/KnowledgeBaseSelector', () => ({
  KnowledgeBaseSelector: () => null,
}))
vi.mock('@/components/chat/ChatModelSelector', () => ({
  ChatModelSelector: () => null,
}))

const { ExplorePage } = await import('../ExplorePage')

let root: Root
let host: HTMLDivElement
let router: ReturnType<typeof createExploreRouter>
let client: QueryClient
/** What the server holds. */
let stored: Record<string, DialogApp>

const settle = () =>
  act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)))
const button = (name: string) =>
  Array.from(host.querySelectorAll('button')).find(
    (item) => (item.getAttribute('aria-label') ?? item.textContent) === name,
  )
const nameInput = () =>
  host.querySelector<HTMLInputElement>(
    'input[placeholder="Enter the assistant name"]',
  )
const type = async (value: string) => {
  const input = nameInput()!
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}
const click = async (name: string) => {
  await act(async () => button(name)!.click())
  await settle()
}
const asksBeforeClosing = () => {
  const event = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(event)
  return event.defaultPrevented
}

beforeEach(async () => {
  stubChatDOM()
  await setProductLanguage('en-US')
  stored = {
    'app-1': app('app-1', 'Finance'),
    'app-2': app('app-2', 'People'),
  }
  vi.mocked(dialogAPI.getDetail).mockImplementation(async (id) =>
    structuredClone(stored[id]),
  )
  vi.mocked(dialogAPI.updateChat).mockReset()
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  router = createExploreRouter(<ExplorePage />)
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    ),
  )
  await settle()
})
afterEach(async () => {
  await act(async () => root.unmount())
  useSettingsDrafts.setState({ drafts: {} })
  host.remove()
  vi.unstubAllGlobals()
})

it('restores the saved settings and closes the panel on Cancel', async () => {
  await click('Chat settings')
  expect(nameInput()!.value).toBe('Finance')
  await type('Finance draft')
  expect(host.textContent).toContain('Unsaved changes')
  await click('Cancel')
  expect(nameInput()).toBeNull()
  expect(document.activeElement).toBe(button('Chat settings'))

  await click('Chat settings')
  expect(nameInput()!.value).toBe('Finance')
  expect(host.textContent).not.toContain('Unsaved changes')
})

it('folds away with the edits, marks the button and answers with what is saved', async () => {
  await click('Chat settings')
  await type('Finance draft')
  await click('Close')
  expect(nameInput()).toBeNull()
  const toggle = button('Chat settings, unsaved changes')!
  expect(toggle.getAttribute('aria-pressed')).toBe('false')
  expect(sent.settings.name).toBe('Finance')
  expect(asksBeforeClosing()).toBe(true)

  await click('Chat settings, unsaved changes')
  expect(nameInput()!.value).toBe('Finance draft')
  await click('Chat settings, unsaved changes')
  expect(nameInput()).toBeNull()

  // Typing the old value again leaves nothing to save.
  await click('Chat settings, unsaved changes')
  await type('Finance')
  expect(button('Chat settings')).toBeDefined()
  expect(asksBeforeClosing()).toBe(false)
})

it('keeps the edits of each app apart and through a background refresh', async () => {
  await click('Chat settings')
  await type('Finance draft')
  await act(async () => router.navigate('/explore/app-2'))
  await settle()
  expect(nameInput()!.value).toBe('People')
  expect(button('Chat settings')).toBeDefined()

  await act(async () => router.navigate('/explore/app-1'))
  await settle()
  expect(nameInput()!.value).toBe('Finance draft')

  stored['app-1'] = {
    ...app('app-1', 'Renamed elsewhere'),
    prompt_config: { system: 'Be brief.', prologue: 'Hi', quote: false },
  } as unknown as DialogApp
  await act(async () => client.invalidateQueries())
  await settle()
  expect(nameInput()!.value).toBe('Finance draft')
  expect(sent.settings).toMatchObject({
    name: 'Renamed elsewhere',
    quote: false,
  })
})

it('keeps the edits when saving fails and answers with them once saved', async () => {
  vi.mocked(dialogAPI.updateChat).mockRejectedValueOnce(new Error('nope'))
  await click('Chat settings')
  await type('Finance draft')
  await click('Save')
  expect(nameInput()!.value).toBe('Finance draft')
  expect(sent.settings.name).toBe('Finance')
  expect(button('Chat settings, unsaved changes')).toBeDefined()

  // The next read is still on its way when the answer to the save arrives.
  vi.mocked(dialogAPI.updateChat).mockResolvedValueOnce(undefined as never)
  vi.mocked(dialogAPI.getDetail).mockReturnValue(new Promise(() => {}))
  await click('Save')
  expect(vi.mocked(dialogAPI.updateChat).mock.lastCall?.[1]).toMatchObject({
    name: 'Finance draft',
  })
  expect(nameInput()!.value).toBe('Finance draft')
  expect(button('Chat settings')).toBeDefined()
  expect(sent.settings.name).toBe('Finance draft')
})

it('is done with the edits when the save ends after leaving the page', async () => {
  let saved!: () => void
  vi.mocked(dialogAPI.updateChat).mockReturnValueOnce(
    new Promise((resolve) => (saved = () => resolve(undefined as never))),
  )
  await click('Chat settings')
  await type('Finance draft')
  await click('Save')
  await act(async () => root.unmount())
  expect(asksBeforeClosing()).toBe(true)
  await act(async () => saved())
  await settle()
  expect(asksBeforeClosing()).toBe(false)
  root = createRoot(host)
})

it('links to the app in Studio and drops the edits with the account', async () => {
  await click('Chat settings')
  const link = Array.from(host.querySelectorAll('a')).find(
    (item) => item.textContent === 'Edit in Studio',
  )
  expect(link?.getAttribute('href')).toBe('/studio/create-app?dialog_id=app-1')

  await type('Finance draft')
  await act(async () =>
    useAuthStore.setState({ token: 'another', isAuthenticated: true }),
  )
  expect(useSettingsDrafts.getState().drafts).toEqual({})
  await act(async () =>
    useAuthStore.setState({ token: null, isAuthenticated: false }),
  )
})

const focus = (element: HTMLElement) => act(async () => element.focus())
const escape = async () => {
  const event = new KeyboardEvent('keydown', {
    key: 'Escape',
    bubbles: true,
    cancelable: true,
  })
  await act(async () => void document.activeElement!.dispatchEvent(event))
  await settle()
}

it('takes the focus where it covers a phone, and gives it back on Escape', async () => {
  vi.stubGlobal('matchMedia', (query: string) =>
    Object.assign(new EventTarget(), { matches: query.includes('40rem') }),
  )
  await focus(button('Chat settings')!)
  await click('Chat settings')
  const panel = nameInput()!.closest('section')!
  expect(document.activeElement).toBe(panel)
  expect(panel.getAttribute('aria-label')).toBe('Chat settings')

  await type('Finance draft')
  await focus(nameInput()!)
  await escape()
  expect(nameInput()).toBeNull()
  // The edit is folded away with the panel, as the button does it.
  const toggle = button('Chat settings, unsaved changes')
  expect(document.activeElement).toBe(toggle)
  await click('Chat settings, unsaved changes')
  expect(nameInput()!.value).toBe('Finance draft')
})

it('leaves the focus alone beside the thread, and Escape to an open list', async () => {
  await focus(button('Chat settings')!)
  await click('Chat settings')
  expect(document.activeElement).toBe(button('Chat settings'))

  await focus(nameInput()!)
  const list = document.createElement('button')
  list.setAttribute('aria-haspopup', 'listbox')
  list.setAttribute('aria-expanded', 'true')
  nameInput()!.after(list)
  await escape()
  expect(nameInput()).not.toBeNull()
  list.setAttribute('aria-expanded', 'false')
  await escape()
  expect(nameInput()).toBeNull()
})

it.each([true, false])(
  'offers retrieval depth only for a saved knowledge app and leaves the %s default alone',
  async (reasoning) => {
    expect(button('Search depth')).toBeUndefined()
    stored['app-2'].kb_ids = ['kb']
    stored['app-2'].prompt_config.system = 'Use {knowledge}'
    stored['app-2'].prompt_config.reasoning = reasoning
    await act(async () => void router.navigate('/explore/app-2'))
    await vi.waitFor(async () => {
      await settle()
      expect(button('Search depth')?.getAttribute('aria-description')).toBe(
        'App default',
      )
    })
    const select = button('Search depth')!
    await act(async () => {
      select.focus()
      select.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }),
      )
    })
    await settle()
    const off = document.querySelector<HTMLElement>(
      '[role="option"][aria-label="Standard"]',
    )!
    expect(off.getAttribute('aria-description')).toContain('standard search')
    await act(async () => off.click())
    await settle()
    expect(button('Search depth')?.getAttribute('aria-description')).toBe(
      'Standard',
    )
    expect(sent.settings).toMatchObject({ reasoning })
    await act(async () => void router.navigate('/explore/app-1'))
    await settle()
    expect(button('Search depth')).toBeUndefined()
    expect(dialogAPI.updateChat).not.toHaveBeenCalled()
  },
)

it('starts unconfigured retrieval at Low, respecting an explicit choice to follow the app', async () => {
  stored['app-2'].kb_ids = ['kb']
  stored['app-2'].prompt_config.system = 'Use {knowledge}'
  delete stored['app-2'].prompt_config.reasoning
  await act(async () => void router.navigate('/explore/app-2'))
  await vi.waitFor(async () => {
    await settle()
    expect(button('Search depth')?.getAttribute('aria-description')).toBe('Low')
  })
  await act(async () => {
    const select = button('Search depth')!
    select.focus()
    select.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }),
    )
  })
  await settle()
  await act(async () =>
    document
      .querySelector<HTMLElement>('[role="option"][aria-label="App default"]')!
      .click(),
  )
  await settle()
  expect(button('Search depth')?.getAttribute('aria-description')).toBe(
    'App default',
  )
  expect(dialogAPI.updateChat).not.toHaveBeenCalled()
})

it('pins explicit app defaults, updates the pin and releases the next question independently', async () => {
  const target = stored['app-2']
  target.kb_ids = ['kb']
  target.prompt_config.system = 'Use {knowledge}'
  const initial = useAuthStore.getState()
  const apps = stable.apps.data
  stable.apps.data = [apps[0], { ...target, tenant_id: 'owner' }]
  const choose = async (label: string) => {
    const trigger = button('Search depth')!
    await act(async () => {
      trigger.focus()
      trigger.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }),
      )
    })
    await settle()
    const option = document.querySelector<HTMLElement>(
      '[role="option"][aria-label="' + label + '"]',
    )!
    await act(async () => option.click())
    await settle()
  }
  await act(async () =>
    useAuthStore.setState({
      user: { id: 'reader', tenant_id: 'org' } as UserInfo,
      isAuthenticated: true,
    }),
  )
  const key = depthStorageKey(useAuthStore.getState(), {
    ...target,
    tenant_id: 'owner',
  })!
  const pin = 'Remember this depth for this app'
  const unpin = 'Use this depth for the next question only'
  try {
    await act(async () => void router.navigate('/explore/app-2'))
    await vi.waitFor(async () => {
      await settle()
      expect(button(pin)).toBeDefined()
    })
    await choose('Standard')
    expect(localStorage.getItem(key)).toBeNull()
    await click(pin)
    expect(localStorage.getItem(key)).toBe('0')
    expect(button(unpin)?.getAttribute('aria-pressed')).toBe('true')
    await choose('Very high')
    expect(localStorage.getItem(key)).toBe('4')
    await choose('App default')
    expect(localStorage.getItem(key)).toBe('inherit')
    await act(async () => void router.navigate('/explore/app-1'))
    await settle()
    expect(button(unpin)).toBeUndefined()
    await act(async () => void router.navigate('/explore/app-2'))
    await vi.waitFor(async () => {
      await settle()
      expect(button(unpin)).toBeDefined()
    })
    expect(button('Search depth')?.getAttribute('aria-description')).toBe(
      'App default',
    )
    await click(unpin)
    expect(localStorage.getItem(key)).toBeNull()
    expect(button(pin)?.getAttribute('aria-pressed')).toBe('false')
    await choose('High')
    expect(localStorage.getItem(key)).toBeNull()
  } finally {
    stable.apps.data = apps
    localStorage.removeItem(key)
    await act(async () => useAuthStore.setState(initial))
  }
})
