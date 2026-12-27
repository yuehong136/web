// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, afterEach, expect, it, vi } from 'vitest'
import { setProductLanguage } from '@/locales/i18n'
import { conversationAPI } from '@/api/conversation'
import { stubChatDOM } from '@/components/chat/__tests__/chat-dom'
import { useAuthStore } from '@/stores/auth'
import type { ExploreSidebar } from '../components/explore-sidebar'

const fixtures = vi.hoisted(() => ({
  apps: {
    isLoading: false,
    data: [{ id: 'app', tenant_id: 'owner', status: '1', name: 'Field notes' }],
  },
  settings: {
    settings: {
      llmId: 'b',
      quote: true,
      kbIds: [],
      tavilyApiKey: '',
      temperature: 0.4,
    },
    loading: false,
  },
  models: {
    isPending: false,
    myLLMs: {
      Vendor: {
        llm: ['a', 'b', 'c'].map((id) => ({
          id,
          name: 'Model ' + id,
          type: 'chat',
          used_token: 0,
          available: true,
        })),
        tags: '',
      },
    },
    modelRequest: { loading: false },
  },
}))
vi.mock('@/hooks/use-model-selector-request', () => ({
  useModelSelectorRequest: () => fixtures.models,
}))
vi.mock('@/hooks/use-dialog-apps', () => ({
  useDialogApps: () => fixtures.apps,
}))
vi.mock('@/hooks/use-chat-settings', () => ({
  useChatSettings: () => fixtures.settings,
  useKnowledgeBases: () => ({
    knowledgeBases: [],
    loadKnowledgeBases: vi.fn(),
  }),
  useRerankModels: () => [],
}))
vi.mock('@/components/chat/ChatSettingsPanel', () => ({
  ChatSettingsPanel: () => null,
  defaultChatSettings: {},
}))
vi.mock('@/components/patterns/chat/prompt-input-attachments', () => ({
  PromptInputAttachments: () => null,
}))
vi.mock('@/pages/explore/components/explore-chat-answer', () => ({
  ExploreChatAnswer: ({ content }: { content: string }) => <p>{content}</p>,
}))
let sidebar: Parameters<typeof ExploreSidebar>[0]
vi.mock('../components/explore-sidebar', () => ({
  ExploreSidebar: (props: typeof sidebar) => {
    sidebar = props
    return null
  },
}))
const app = { ...fixtures.apps.data[0] }
const other = { ...app, id: 'other', name: 'Other app' }
const { ExplorePage } = await import('@/pages/explore/ExplorePage')
let root: Root
let host: HTMLDivElement
let client: QueryClient
const initialToken = useAuthStore.getState().token

const click = async (name: string, parent: ParentNode = document) => {
  const button = [...parent.querySelectorAll('button')].find(
    (element) =>
      (element.getAttribute('aria-label') ?? element.textContent?.trim()) ===
      name,
  )
  expect(button, name).toBeTruthy()
  await act(async () => button!.click())
}
const field = () =>
  host.querySelector<HTMLTextAreaElement>('.chat-composer textarea')!
const type = async (text: string) => {
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      'value',
    )!.set!.call(field(), text)
    field().dispatchEvent(new Event('input', { bubbles: true }))
  })
}
const ask = async (text: string) => {
  await type(text)
  await act(async () => {
    field().dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Enter',
        bubbles: true,
        cancelable: true,
      }),
    )
  })
}
const render = () =>
  act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/explore']}>
          <ExplorePage />
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  )
beforeEach(async () => {
  stubChatDOM()
  await setProductLanguage('en-US')
  vi.stubGlobal('matchMedia', () =>
    Object.assign(new EventTarget(), { matches: false }),
  )
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  client.clear()
  useAuthStore.setState({ token: initialToken })
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  for (const row of fixtures.models.myLLMs.Vendor.llm) row.available = true
  fixtures.apps.data = [{ ...app }]
  fixtures.apps.isLoading = false
  fixtures.models.isPending = false
})
it('does not send the original draft, asks only the chosen model next, then restores the draft and drop target', async () => {
  const compare = vi
    .spyOn(conversationAPI, 'comparison')
    .mockImplementation(
      async ({ llm_id }) =>
        new Response(
          `data: {"data":{"answer":"Answer ${llm_id}","final":true}}\n\ndata: {"data":true}\n\n`,
          { headers: { 'Content-Type': 'text/event-stream' } },
        ),
    )
  const original = vi.spyOn(conversationAPI, 'completion')
  await render()
  await type('original draft')
  await click('Compare models')
  expect(field().value).toBe('')
  expect(compare).not.toHaveBeenCalled()
  await click('Add model')
  expect(host.querySelectorAll('.comparison-heading fieldset')).toHaveLength(3)
  await click('Remove model')
  await ask('first')
  expect(compare.mock.calls.map(([r]) => r.llm_id)).toEqual(['b', 'a'])
  expect(compare.mock.calls[0][0].messages.map((m) => m.content)).toEqual([
    'first',
  ])
  await click('Continue here')
  expect(host.textContent).toContain('Continuing with Model b')
  await ask('follow up')
  expect(compare.mock.calls.map(([r]) => r.llm_id)).toEqual(['b', 'a', 'b'])
  expect(compare.mock.calls[2][0].messages.map((m) => m.content)).toEqual([
    'first',
    'Answer b',
    'follow up',
  ])
  await click('Compare all')
  await click('Exit comparison')
  const dialog = () => document.querySelector('[role="alertdialog"]')!
  expect(dialog()).toBeTruthy()
  await click('Cancel', dialog())
  expect(host.textContent).toContain('Answer b')
  await click('Exit comparison')
  await click('Exit comparison', dialog())
  expect(field().value).toBe('original draft')
  expect(original).not.toHaveBeenCalled()
  await act(async () => {
    field().dispatchEvent(
      Object.assign(new Event('dragenter', { bubbles: true }), {
        dataTransfer: { types: ['Files'] },
      }),
    )
  })
  expect(host.textContent).toContain('Release to upload files')
})
it('offers configuration without launching accidental calls if fewer than two models are available', async () => {
  const compare = vi.spyOn(conversationAPI, 'comparison')
  fixtures.models.myLLMs.Vendor.llm
    .slice(1)
    .forEach((model) => (model.available = false))
  await render()
  await click('Compare models')
  expect(host.textContent).toContain('Enable at least two chat models')
  expect(host.querySelector('a[href="/settings/model-providers"]')).toBeTruthy()
  expect(compare).not.toHaveBeenCalled()
  await click('Exit comparison')
  expect(field()).toBeTruthy()
})
it('stops all pending requests on app or identity change, including a batched switch back', async () => {
  const compare = vi
    .spyOn(conversationAPI, 'comparison')
    .mockImplementation(() => new Promise(() => {}))
  await render()
  await click('Compare models')
  await ask('running')
  expect(compare).toHaveBeenCalledTimes(2)
  fixtures.apps.data[0].id = 'other'
  await render()
  expect(
    compare.mock.calls.every(([, options]) => options.signal.aborted),
  ).toBe(true)
  expect(host.textContent).not.toContain('running')
  await ask('other request')
  expect(compare).toHaveBeenCalledTimes(4)
  await act(async () => {
    useAuthStore.setState({ token: 'changed' })
    useAuthStore.setState({ token: initialToken })
  })
  expect(
    compare.mock.calls.every(([, options]) => options.signal.aborted),
  ).toBe(true)
  expect(host.querySelector('.model-comparison')).toBeNull()
})

it('confirms removing a model with replies even when that model is no longer available', async () => {
  const compare = vi
    .spyOn(conversationAPI, 'comparison')
    .mockImplementation(
      async ({ llm_id }) =>
        new Response(
          `data: {"data":{"answer":"Answer ${llm_id}","final":true}}\n\ndata: {"data":true}\n\n`,
          { headers: { 'Content-Type': 'text/event-stream' } },
        ),
    )
  await render()
  await click('Compare models')
  await click('Add model')
  await ask('question')
  expect(compare).toHaveBeenCalledTimes(3)
  fixtures.models.myLLMs.Vendor.llm[2].available = false
  fixtures.models.myLLMs = { ...fixtures.models.myLLMs }
  await render()
  expect(host.querySelector('[role="alert"]')).toBeTruthy()
  const dialog = () => document.querySelector('[role="alertdialog"]')!
  await click('Remove model')
  expect(dialog().textContent).toContain('Remove the third model?')
  await click('Cancel', dialog())
  expect(host.textContent).toContain('Answer c')
  await click('Remove model')
  await click('Remove model', dialog())
  expect(host.textContent).not.toContain('Answer c')
  expect(host.textContent).toContain('Answer a')
  expect(host.textContent).toContain('Answer b')
  await ask('continue with two')
  expect(compare.mock.calls.slice(3).map(([r]) => r.llm_id)).toEqual(['b', 'a'])
})

// Capture the serialized requests after both conversation adapters have run.
const captureChat = () => {
  const requests: {
    path: string
    body: {
      messages: { role: string; content: string }[]
      chat_id?: string
      session_id?: string
    }
  }[] = []
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    const path = new URL(url, 'http://localhost').pathname
    const id = path.match(/\/chats\/([^/]+)\/sessions$/)?.[1]
    if (id) {
      return Response.json({
        code: 0,
        data:
          init.method === 'POST' ? { id: 'session-' + id, messages: [] } : [],
      })
    }
    requests.push({ path, body: JSON.parse(String(init.body)) })
    return new Response(
      'data: {"data":{"answer":"Saved answer","final":true}}\n\ndata: {"data":true}\n\n',
      { headers: { 'Content-Type': 'text/event-stream' } },
    )
  })
  return requests
}

it.each([
  { scenario: 'deleted default', explicit: false, next: [] },
  { scenario: 'replaced default', explicit: false, next: [other] },
  { scenario: 'deleted selection', explicit: true, next: [] },
  {
    scenario: 'disabled selection',
    explicit: true,
    next: [{ ...app, status: '0' }, other],
  },
])(
  'isolates the next request after a $scenario during comparison',
  async ({ explicit, next }) => {
    const requests = captureChat()
    if (explicit) fixtures.apps.data = [other, app]
    await render()
    if (explicit) await act(async () => sidebar.onAppSelect(app.id))
    await ask('private history')
    expect(requests[0].body).toMatchObject({
      chat_id: 'app',
      session_id: 'session-app',
    })
    await type('private draft')
    await click('Compare models')
    fixtures.apps.data = next
    await render()
    await click('Exit comparison')
    expect.soft(field().value).toBe('')
    expect.soft(host.textContent).not.toContain('private history')
    await ask('new question')
    expect(requests).toHaveLength(2)
    const { path, body } = requests[1]
    expect.soft(body.messages.map((m) => m.content)).toEqual(['new question'])
    if (next.length) {
      expect(path).toMatch(/\/chat\/completions$/)
      expect(body).toMatchObject({
        chat_id: 'other',
        session_id: 'session-other',
      })
    } else {
      expect(path).toMatch(/\/llm\/chat_service_sse$/)
      expect(body).not.toHaveProperty('chat_id')
      expect(body).not.toHaveProperty('session_id')
    }
  },
)

it('keeps the same app history, draft and session through comparison and a list refresh', async () => {
  const requests = captureChat()
  const create = vi.spyOn(conversationAPI, 'createConversation')
  await render()
  await ask('first question')
  await type('kept draft')
  await click('Compare models')
  fixtures.apps.data = [other, { ...app, name: 'Renamed' }]
  await render()
  await click('Exit comparison')
  expect(field().value).toBe('kept draft')
  expect(host.textContent).toContain('first question')
  await ask('second question')
  expect(create).toHaveBeenCalledOnce()
  expect(requests[1].body).toMatchObject({
    chat_id: 'app',
    session_id: 'session-app',
  })
})

it('keeps explicit direct chat when the app list refreshes', async () => {
  const requests = captureChat()
  await render()
  await act(async () => sidebar.onAppSelect(''))
  await ask('direct question')
  fixtures.apps.data = [other]
  await render()
  await ask('follow up')
  expect(requests[1].path).toMatch(/\/llm\/chat_service_sse$/)
  expect(requests[1].body.messages.map((m) => m.content)).toEqual([
    'direct question',
    'Saved answer',
    'follow up',
  ])
})

it('waits for the first app and seeds fresh comparison columns from the new owner', async () => {
  fixtures.apps.data = []
  fixtures.apps.isLoading = true
  await render()
  expect(field()).toBeNull()
  fixtures.apps.data = [app]
  fixtures.apps.isLoading = false
  await render()
  await click('Compare models')
  fixtures.apps.data = [{ ...other, tenant_id: 'other-owner' }]
  fixtures.models.isPending = true
  const inventory = fixtures.models.myLLMs
  fixtures.models.myLLMs = { Vendor: { llm: [], tags: '' } }
  await render()
  fixtures.models.myLLMs = inventory
  fixtures.models.isPending = false
  expect(field()).toBeNull()
  await render()
  expect(host.querySelectorAll('.comparison-heading fieldset')).toHaveLength(2)
})

it('ignores a late session creation after switching to direct chat', async () => {
  const requests = captureChat()
  let finish!: () => void
  const create = vi
    .spyOn(conversationAPI, 'createConversation')
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = () => resolve({ id: 'late', messages: [], reference: [] })
        }),
    )
  await render()
  await ask('old question')
  expect(create).toHaveBeenCalledOnce()
  fixtures.apps.data = []
  await render()
  await act(async () => finish())
  expect(requests).toEqual([])
  await ask('only new')
  expect(requests[0].body.messages).toEqual([
    { role: 'user', content: 'only new' },
  ])
})

it('discards the previous owner draft even when the app ID is unchanged', async () => {
  await render()
  await type('private draft')
  fixtures.apps.data = [{ ...app, tenant_id: 'other-owner' }]
  await render()
  expect(field().value).toBe('')
})

it('aborts an active single chat and ignores its late response after the app is disabled', async () => {
  const requests = captureChat()
  let reply!: () => void
  const completion = vi
    .spyOn(conversationAPI, 'completion')
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          reply = () =>
            resolve(
              new Response(
                'data: {"data":{"answer":"late answer","final":true}}\n\n',
              ),
            )
        }),
    )
  await render()
  await ask('old question')
  const signal = completion.mock.calls[0][1]?.signal
  expect(signal?.aborted).toBe(false)
  fixtures.apps.data = [{ ...app, status: '0' }, other]
  await render()
  expect(signal?.aborted).toBe(true)
  await ask('new question')
  await act(async () => reply())
  expect(requests[0].body.session_id).toBe('session-other')
  expect(host.textContent).not.toContain('late answer')
  expect(host.textContent).toContain('Saved answer')
})
