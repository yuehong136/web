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

const fixtures = vi.hoisted(() => ({
  apps: {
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
  fixtures.apps.data[0].id = 'app'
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
