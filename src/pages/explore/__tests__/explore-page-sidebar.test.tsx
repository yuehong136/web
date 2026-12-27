// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import i18n, { setProductLanguage } from '@/locales/i18n'
import { conversationAPI } from '@/api/conversation'
import { AppShell } from '@/components/layout/app-shell'
import { stubChatDOM } from '@/components/chat/__tests__/chat-dom'
import { useUIStore } from '@/stores'
import type { DialogApp } from '@/types/api'

const app = {
  id: 'app-1',
  name: 'Field notes',
  description: '',
  icon: '',
  status: '1',
  llm_id: '',
  prompt_config: { prologue: 'Ask about the field notes.' },
} as unknown as DialogApp
// Hook results keep their identity between renders, as Query results do.
const stable = vi.hoisted(() => ({
  apps: { data: [] as unknown[], isLoading: false, error: null },
  settings: {
    settings: { llmId: '', tavilyApiKey: '' },
    loading: false,
    saving: false,
    saveSettings: () => undefined,
  },
  knowledge: { knowledgeBases: [], loadKnowledgeBases: () => undefined },
  rerank: [],
  models: { myLLMs: {}, modelRequest: { loading: false, error: null } },
  send: () => undefined,
}))
stable.apps.data = [app]

vi.mock('@/hooks/use-model-selector-request', () => ({
  useModelSelectorRequest: () => stable.models,
}))
vi.mock('@/hooks/use-dialog-apps', () => ({
  useDialogApps: () => stable.apps,
  useDialogAppById: (id: string | null) => ({
    app: (stable.apps.data as DialogApp[]).find((item) => item.id === id),
    error: null,
  }),
}))
vi.mock('@/hooks/use-chat-settings', () => ({
  useChatSettings: () => stable.settings,
  useKnowledgeBases: () => stable.knowledge,
  useRerankModels: () => stable.rerank,
}))
vi.mock('@/pages/explore/hooks/use-explore-send', () => ({
  useExploreSend: () => stable.send,
}))
vi.mock('@/components/chat/ChatSettingsPanel', () => ({
  ChatSettingsPanel: () => null,
  defaultChatSettings: {},
}))
// The thread and attachment list pull antd-x code blocks Vitest cannot load.
vi.mock('../components/explore-thread', () => ({ ExploreThread: () => null }))
vi.mock('@/components/patterns/chat/prompt-input-attachments', () => ({
  PromptInputAttachments: () => null,
}))
vi.mock('../components/explore-chat-answer', () => ({
  ExploreChatAnswer: ({ content }: { content: string }) => <p>{content}</p>,
}))
vi.mock('@/components/layout/sidebar-utilities', () => ({
  SidebarUtilities: () => <button>Account</button>,
}))
vi.mock('@/components/layout/SidebarConversations', () => ({
  SidebarConversations: () => null,
}))

const { ExplorePage } = await import('../ExplorePage')

let container: HTMLDivElement
let root: Root
let translate: { mock: { calls: unknown[][] } }
// Only the sidebar panel asks for its tab list's label, so this counts the
// times the panel was rendered.
const panelRenders = () =>
  translate.mock.calls.filter(([key]) => key === 'explore.sidebar.navigation')
    .length
const settle = () => act(async () => new Promise((done) => setTimeout(done)))
const click = (element: HTMLElement) => act(async () => element.click())
const panel = () =>
  container.querySelector<HTMLElement>('[data-secondary-panel] aside')!
const tab = (name: string) =>
  Array.from(panel().querySelectorAll<HTMLButtonElement>('[role="tab"]')).find(
    (element) => element.textContent === name,
  )!
// The page's own header action; the shell shows it in the workbench header.
const chatSettings = () =>
  container.querySelector<HTMLButtonElement>(
    'button[aria-label="Chat settings"]',
  )!
/** Renders the page three times without changing anything the sidebar shows. */
const renderThePage = async () => {
  for (let index = 0; index < 3; index += 1) {
    const pressed = chatSettings().getAttribute('aria-pressed')
    await click(chatSettings())
    expect(chatSettings().getAttribute('aria-pressed')).not.toBe(pressed)
  }
}

beforeEach(async () => {
  stubChatDOM()
  vi.stubGlobal('matchMedia', (query: string) =>
    Object.assign(new EventTarget(), {
      matches: 1280 >= (query === '(min-width: 64rem)' ? 1024 : 768),
    }),
  )
  useUIStore.setState({ sidebarCollapsed: false })
  await setProductLanguage('en-US')
  vi.spyOn(conversationAPI, 'getConversationPage').mockResolvedValue({
    sessions: [{ id: 'c-1', name: 'First conversation', update_time: 1 }],
    hasMore: false,
  })
  vi.spyOn(conversationAPI, 'getConversationDetail').mockResolvedValue({
    id: 'c-1',
    name: 'First conversation',
    messages: [],
  } as never)
  translate = vi.spyOn(i18n, 't')
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  await act(async () =>
    root.render(
      <QueryClientProvider
        client={
          new QueryClient({ defaultOptions: { queries: { retry: false } } })
        }
      >
        <MemoryRouter initialEntries={['/explore']}>
          <AppShell>
            <ExplorePage />
          </AppShell>
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  )
  await settle()
})
afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('does not draw the sidebar panel again when the page renders with nothing new for it', async () => {
  expect(panel().textContent).toContain('Field notes')
  const settled = panelRenders()
  expect(settled).toBeGreaterThan(0)
  await renderThePage()
  expect(panelRenders()).toBe(settled)
})

it('still follows the tabs and the conversations, and stays as drawn between them', async () => {
  await click(tab('Topics'))
  await settle()
  expect(tab('Topics').getAttribute('aria-selected')).toBe('true')
  expect(conversationAPI.getConversationPage).toHaveBeenCalledWith(
    'app-1',
    expect.objectContaining({ page: 1 }),
  )
  const row = Array.from(panel().querySelectorAll('a')).find(
    (element) => element.textContent === 'First conversation',
  )!
  expect(row).toBeTruthy()

  const listed = panelRenders()
  await renderThePage()
  expect(panelRenders()).toBe(listed)

  await click(row)
  await settle()
  expect(conversationAPI.getConversationDetail).toHaveBeenCalledWith(
    'app-1',
    'c-1',
  )
  expect(panel().querySelector('[aria-current="true"]')?.textContent).toContain(
    'First conversation',
  )
  const opened = panelRenders()
  expect(opened).toBeGreaterThan(listed)
  await renderThePage()
  expect(panelRenders()).toBe(opened)

  await click(tab('Workspace'))
  expect(tab('Workspace').getAttribute('aria-selected')).toBe('true')
  expect(panel().textContent).toContain('Discover')
})
