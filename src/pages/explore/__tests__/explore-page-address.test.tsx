// @vitest-environment jsdom
import { act, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { RouterProvider } from 'react-router/dom'
import { QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { setProductLanguage } from '@/locales/i18n'
import { APIError } from '@/api/client'
import { conversationAPI, type ConversationSession } from '@/api/conversation'
import { stubChatDOM } from '@/components/chat/__tests__/chat-dom'
import { createQueryClient } from '@/lib/query-client'
import { useAuthStore } from '@/stores/auth'
import { useUIStore } from '@/stores/ui'
import type { DialogApp } from '@/types/api'
import { NEW_CHAT } from '../hooks/use-explore-address'
import { createExploreRouter } from './explore-router'

const app = (id: string, name: string) =>
  ({
    id,
    name,
    description: '',
    icon: '',
    status: '1',
    llm_id: '',
    prompt_config: { prologue: '' },
  }) as unknown as DialogApp
// Hook results keep their identity between renders, as Query results do.
const stable = vi.hoisted(() => ({
  apps: { data: [] as unknown[], isLoading: false, error: null },
  appError: null as Error | null,
  settings: {
    settings: { llmId: 'model@Vendor', tavilyApiKey: '' },
    loading: false,
    saving: false,
    saveSettings: () => undefined,
  },
  knowledge: { knowledgeBases: [], loadKnowledgeBases: () => undefined },
  useSettings: vi.fn((_app?: string) => stable.settings),
  rerank: [],
  models: { myLLMs: {}, modelRequest: { loading: false, error: null } },
}))
stable.apps.data = [app('app-1', 'Field notes'), app('app-2', 'Star maps')]

vi.mock('@/hooks/use-model-selector-request', () => ({
  useModelSelectorRequest: () => stable.models,
}))
vi.mock('@/hooks/use-dialog-apps', () => ({
  useDialogApps: () => stable.apps,
  useDialogAppById: (id: string | null) => ({
    app: (stable.apps.data as DialogApp[]).find((item) => item.id === id),
    error: id ? stable.appError : null,
    refetch: vi.fn(),
  }),
}))
vi.mock('@/hooks/use-chat-settings', () => ({
  useChatSettings: stable.useSettings,
  useKnowledgeBases: () => stable.knowledge,
  useRerankModels: () => stable.rerank,
}))
vi.mock('@/components/chat/ChatSettingsPanel', () => ({
  ChatSettingsPanel: () => null,
  defaultChatSettings: {},
}))
// Code blocks and attachments pull antd-x modules Vitest cannot load.
vi.mock('@/components/patterns/chat/prompt-input-attachments', () => ({
  PromptInputAttachments: () => null,
}))
vi.mock('../components/explore-chat-answer', () => ({
  ExploreChatAnswer: (props: { content: string; notice: ReactNode }) => (
    <>
      <p data-answer-text>{props.content}</p>
      {props.notice}
    </>
  ),
}))

const { ExplorePage } = await import('../ExplorePage')
const { forgetThreads } = await import('../unfinished-threads')

/** A turn as the service stores it: only once its answer is complete. */
const stored = (id: string, question: string, reply: string) => [
  { role: 'user', id, content: question },
  { role: 'assistant', id, content: reply, created_at: 1 },
]
const history = (id: string): ConversationSession => ({
  id,
  name: `Name of ${id}`,
  messages: [
    { role: 'user', id: 't1', content: `${id} question` },
    { role: 'assistant', id: 't1', content: `${id} answer` },
  ],
  reference: [],
})

let host: HTMLDivElement
let root: Root
let router: ReturnType<typeof createExploreRouter>
let answer: {
  body: Parameters<typeof conversationAPI.completion>[0]
  say: (text: string) => Promise<void>
  complete: () => Promise<void>
}
const read = vi.spyOn(conversationAPI, 'getConversationDetail')
const create = vi.spyOn(conversationAPI, 'createConversation')

const settle = () =>
  act(async () => new Promise((done) => setTimeout(done, 40)))
const mount = async (entry: string) => {
  router = createExploreRouter(<ExplorePage />, entry)
  await act(async () =>
    root.render(
      <QueryClientProvider
        // With the retries the app has: a failure is still told at once.
        client={createQueryClient()}
      >
        <RouterProvider router={router} />
      </QueryClientProvider>,
    ),
  )
  await settle()
}
const go = async (to: string | number) => {
  await act(async () => void router.navigate(to as string))
  await settle()
}
const address = () =>
  router.state.location.pathname + router.state.location.search
const text = () =>
  host.querySelector('[role="log"]')?.textContent ??
  host.querySelector('main')?.textContent ??
  ''
const heading = () => host.querySelector('h1')?.textContent
const named = (label: string) =>
  [...host.querySelectorAll<HTMLElement>('button,a')].find(
    (element) =>
      (element.getAttribute('aria-label') ?? element.textContent) === label,
  )
const click = async (label: string) => {
  const element = named(label)
  if (!element) throw new Error(`No ${label}`)
  await act(async () => {
    element.focus()
    element.click()
  })
  await settle()
}
const composer = () =>
  host.querySelector<HTMLTextAreaElement>('.chat-composer textarea')
const unavailable = () =>
  host.querySelector<HTMLElement>('[data-conversation-unavailable]')
const type = (value: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      'value',
    )!.set!.call(composer(), value)
    composer()!.dispatchEvent(new Event('input', { bubbles: true }))
  })
const ask = async (question: string) => {
  await type(question)
  await act(
    async () =>
      void composer()!.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'Enter',
          bubbles: true,
          cancelable: true,
        }),
      ),
  )
  await settle()
}
const asksBeforeClosing = () => {
  const event = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(event)
  return event.defaultPrevented
}

beforeEach(async () => {
  stubChatDOM()
  stable.appError = null
  useUIStore.setState({ sidebarCollapsed: false })
  await setProductLanguage('en-US')
  vi.spyOn(conversationAPI, 'getConversationPage').mockResolvedValue({
    sessions: [{ id: 'c-1', name: 'Rocks', update_time: 300 }],
    hasMore: false,
  })
  read.mockReset().mockImplementation(async (_app, id) => history(id))
  create.mockReset().mockResolvedValue({ ...history('c-new'), name: 'New' })
  vi.spyOn(conversationAPI, 'completion').mockImplementation(async (body) => {
    let stream!: ReadableStreamDefaultController<Uint8Array>
    const write = async (event: unknown) => {
      await act(async () =>
        stream.enqueue(
          new TextEncoder().encode(`data: ${JSON.stringify(event)}\n\n`),
        ),
      )
      await settle()
    }
    answer = {
      body,
      say: (words) => write({ code: 0, data: { answer: words } }),
      complete: async () => {
        await write({ code: 0, data: true })
        await act(async () => stream.close())
        await settle()
      },
    }
    return new Response(
      new ReadableStream({ start: (controller) => void (stream = controller) }),
      { headers: { 'content-type': 'text/event-stream' } },
    )
  })
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  forgetThreads()
  host.remove()
  useAuthStore.setState({ token: null, isAuthenticated: false })
  vi.unstubAllGlobals()
})

it('opens the conversation of the address, with an outline until it is read', async () => {
  let arrive!: (detail: ConversationSession) => void
  read.mockReturnValueOnce(new Promise((done) => (arrive = done)))
  await mount('/explore/app-2/c-1')
  expect(read).toHaveBeenCalledExactlyOnceWith('app-2', 'c-1')
  expect(host.querySelector('[aria-busy="true"]')).not.toBeNull()
  // Neither the start of a new chat, nor a composer that sends into nothing.
  expect(host.textContent).not.toContain('How can I help')
  expect(composer()).toBeNull()

  await act(async () => arrive(history('c-1')))
  await settle()
  expect(text()).toContain('c-1 answer')
  expect(heading()).toBe('Name of c-1')
  expect(host.querySelectorAll('h1')).toHaveLength(1)
  expect(
    host
      .querySelector('[data-conversation][aria-current="true"]')
      ?.getAttribute('href'),
  ).toBe('/explore/app-2/c-1')
})

it('moves between conversations, apps and the market with Back and Forward', async () => {
  await mount('/explore')
  expect(heading()).toBe('Field notes')
  await go('/explore/app-1/c-1')
  await go('/explore/app-2/c-2')
  expect(text()).toContain('c-2 answer')
  await go('/explore?view=market')
  expect(heading()).toBe('App Market')

  await go(-1)
  expect(text()).toContain('c-2 answer')
  await go(-1)
  expect(text()).toContain('c-1 answer')
  expect(text()).not.toContain('c-2')
  await go(-1)
  expect(heading()).toBe('Field notes')
  expect(host.querySelector('[role="log"]')).toBeNull()
  await go(1)
  expect(text()).toContain('c-1 answer')
  expect(read.mock.calls.map(([, id]) => id)).toEqual([
    'c-1',
    'c-2',
    'c-2',
    'c-1',
    'c-1',
  ])
})

it('gives a new conversation its address while the answer goes on', async () => {
  await mount('/explore/app-1')
  await ask('Which rocks are red?')
  expect(address()).toBe('/explore/app-1/c-new')
  const thread = host.querySelector('[role="log"]')
  await answer.say('Sandstone')
  expect(text()).toContain('Sandstone')
  expect(asksBeforeClosing()).toBe(true)
  await answer.complete()
  expect(text()).toContain('Which rocks are red?')
  expect(host.querySelector('[role="log"]')).toBe(thread)
  expect(host.querySelector('[data-conversation-unsaved]')).toBeNull()
  // Neither read again, nor another entry in the history.
  expect(read).not.toHaveBeenCalled()
  expect(asksBeforeClosing()).toBe(false)
  await go('/explore/app-2')
  await go(-1)
  expect(address()).toBe('/explore/app-1/c-new')
  expect(address()).not.toContain('rocks')
})

it('starts again from an app that is chosen, and stays where its own entry is', async () => {
  await mount('/explore/app-1/c-1')
  // The page's entry in the navigation leads to where the page is.
  await go('/explore/app-1/c-1')
  expect(read).toHaveBeenCalledTimes(1)
  await click('Workspace')
  expect(text()).toContain('c-1 answer')
  await act(async () =>
    host.querySelector<HTMLElement>('a[href="/explore/app-2"]')!.click(),
  )
  await settle()
  expect(address()).toBe('/explore/app-2')
  expect(heading()).toBe('Star maps')
})

it.each([
  ['an id that is none', '/explore/app-1/..%2Fc-1', undefined, '/explore'],
  ['a deleted conversation', '/explore/app-1/gone', '102', '/explore/app-1'],
  ['somebody else’s app', '/explore/theirs/c-1', '109', '/explore'],
])('says that %s cannot be opened', async (_what, entry, code, start) => {
  if (code) read.mockRejectedValue(new APIError(200, code, 'private detail'))
  await mount(entry)
  expect(unavailable()?.getAttribute('role')).toBe('alert')
  expect(host.textContent).not.toContain('private detail')
  expect(host.querySelectorAll('h1')).toHaveLength(1)
  expect(composer()).toBeNull()
  expect(named('Retry')).toBeUndefined()
  await click('New chat')
  expect(unavailable()).toBeNull()
  expect(composer()).not.toBeNull()
  // The button left with its message, and passes the keyboard on.
  expect(document.activeElement).toBe(composer())
  expect(address()).toBe(start)
})

it('waits for the app of the address, and for its settings until it is known', async () => {
  stable.useSettings.mockClear()
  await mount('/explore/unread')
  expect(host.querySelector('[data-conversation-loading]')).not.toBeNull()
  expect(composer()).toBeNull()
  // They are read by the same request, which must not be retried for them.
  expect(stable.useSettings).not.toHaveBeenCalledWith('unread')
  await go('/explore/app-1')
  expect(composer()).not.toBeNull()
  expect(stable.useSettings).toHaveBeenLastCalledWith('app-1')
})

it('reads a conversation again after a failed request', async () => {
  read.mockRejectedValueOnce(new Error('offline'))
  await mount('/explore/app-1/c-1')
  expect(unavailable()).not.toBeNull()
  await click('Retry')
  expect(text()).toContain('c-1 answer')
  expect(document.activeElement).toBe(composer())
})

it('offers the way back from an app that cannot be read', async () => {
  stable.appError = new APIError(200, '102', 'private detail')
  await mount('/explore/gone/c-1')
  expect(unavailable()).not.toBeNull()
  // Nothing can be started or listed in it either.
  expect(host.textContent).toContain('Select an app first')
  await click('New chat')
  expect(address()).toBe('/explore')
  expect(heading()).toBe('Field notes')
})

it('says so when no answer in a conversation has been saved', async () => {
  read.mockResolvedValueOnce({
    ...history('c-1'),
    messages: [],
  })
  await mount('/explore/app-1/c-1')
  const note = host.querySelector('[data-conversation-unsaved]')
  expect(note).not.toBeNull()
  await act(async () => note!.querySelector('button')!.click())
  await settle()
  expect(text()).toContain('c-1 answer')
  expect(host.querySelector('[data-conversation-unsaved]')).toBeNull()
})

it('asks the service again for another account', async () => {
  await mount('/explore/app-1/c-1')
  expect(text()).toContain('c-1 answer')
  read.mockRejectedValue(new APIError(200, '109', 'private detail'))
  await act(async () =>
    useAuthStore.setState({ token: 'another', isAuthenticated: true }),
  )
  await settle()
  expect(read).toHaveBeenCalledTimes(2)
  expect(unavailable()).not.toBeNull()
  expect(host.textContent).not.toContain('c-1 answer')
  expect(heading()).not.toContain('Name of c-1')
})

/** What was asked and what was said, with how an answer ended. */
const thread = () =>
  [...host.querySelectorAll('[data-message-role]')].map((row) => {
    const words = row.querySelector('p')?.textContent ?? row.textContent
    const end = row
      .querySelector('[data-run-notice]')
      ?.getAttribute('data-run-notice')
    return end ? `${words} (${end})` : words
  })
const press = async (key: string) => {
  await act(
    async () =>
      void composer()!.dispatchEvent(
        new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
      ),
  )
  await settle()
}
const first = ['c-1 question', 'c-1 answer']

it.each(['/knowledge', '/explore/app-1/c-2'])(
  'still shows a stopped question and its part of an answer after a look at %s',
  async (elsewhere) => {
    await mount('/explore/app-1/c-1')
    await ask('second')
    await answer.say('half')
    await press('Escape')
    const left = [...first, 'second', 'half (locallyStopped)']
    expect(thread()).toEqual(left)
    await go(elsewhere)
    await go(-1)
    expect(thread()).toEqual(left)

    // It stays in its place when the conversation goes on, and is there once.
    await ask('third')
    const { id } = answer.body.messages.at(-1)!
    await answer.say('re: third')
    await answer.complete()
    read.mockImplementation(async (_app, conversation) => ({
      ...history(conversation),
      messages: [
        ...history(conversation).messages!,
        ...stored(id!, 'third', 're: third'),
      ],
    }))
    for (let visit = 0; visit < 2; visit++) {
      await go(elsewhere)
      await go(-1)
      expect(thread()).toEqual([...left, 'third', 're: third'])
    }
  },
)

it('stops an answer with the page, and shows the complete one if it was stored', async () => {
  await mount('/explore/app-1/c-1')
  await ask('second')
  const { id } = answer.body.messages.at(-1)!
  await answer.say('half')
  await go('/knowledge')
  await go(-1)
  expect(thread()).toEqual([...first, 'second', 'half (locallyStopped)'])

  read.mockImplementation(async (_app, conversation) => ({
    ...history(conversation),
    messages: [
      ...history(conversation).messages!,
      ...stored(id!, 'second', 'half and the rest'),
    ],
  }))
  await go('/knowledge')
  await go(-1)
  expect(thread()).toEqual([...first, 'second', 'half and the rest'])
})

it('keeps a question that failed at once, and the answer another one was to replace', async () => {
  await mount('/explore/app-1/c-1')
  await click('Regenerate')
  await answer.say('Something else')
  await go('/knowledge')
  await go(-1)
  expect(thread()).toEqual(first)

  vi.spyOn(conversationAPI, 'completion').mockRejectedValue(new Error('down'))
  await ask('second')
  const left = thread()
  expect(left.at(-1)).toMatch(/\(failed\)$/)
  await go('/knowledge')
  await go(-1)
  expect(thread()).toEqual(left)
})

it('keeps a failed first question on Back and retries it in the same app', async () => {
  create.mockRejectedValueOnce(new Error('down'))
  const direct = vi
    .spyOn(conversationAPI, 'chatServiceStream')
    .mockRejectedValue(new Error('Unexpected direct chat'))
    .mockClear()
  const completion = vi.mocked(conversationAPI.completion).mockClear()
  await mount('/explore/app-1')
  await ask('first')
  expect(address()).toBe('/explore/app-1')
  const failed = thread()
  expect(failed).toEqual(['first', expect.stringMatching(/\(failed\)$/)])
  await go('/knowledge')
  await go(-1)
  expect(thread()).toEqual(failed)
  expect(create).toHaveBeenCalledTimes(1)
  expect(completion).not.toHaveBeenCalled()
  expect(direct).not.toHaveBeenCalled()

  await click('Retry')
  expect(create).toHaveBeenCalledTimes(2)
  expect(create).toHaveBeenLastCalledWith('app-1', 'first')
  expect(completion).toHaveBeenCalledTimes(1)
  expect(answer.body).toMatchObject({
    chat_id: 'app-1',
    session_id: 'c-new',
    messages: [{ role: 'user', content: 'first' }],
  })
  const firstId = answer.body.messages.at(-1)!.id!
  await answer.say('re: first')
  await answer.complete()
  await ask('second')
  const secondId = answer.body.messages.at(-1)!.id!
  await answer.say('re: second')
  await answer.complete()
  const left = ['first', 're: first', 'second', 're: second']
  expect(thread()).toEqual(left)

  read.mockImplementation(async (_app, conversation) => ({
    ...history(conversation),
    messages: [
      ...stored(firstId, 'first', 're: first'),
      ...stored(secondId, 'second', 're: second'),
    ],
  }))
  await go('/knowledge')
  await go(-1)
  expect(address()).toBe('/explore/app-1/c-new')
  expect(thread()).toEqual(left)
  expect(completion).toHaveBeenCalledTimes(2)
  expect(create).toHaveBeenCalledTimes(2)
  expect(direct).not.toHaveBeenCalled()
  direct.mockRestore()
})

it('finds a chat again that was left before it had an address', async () => {
  create.mockReturnValue(new Promise(() => undefined))
  await mount('/explore')
  await ask('Which rocks are red?')
  expect(address()).toBe('/explore')
  await go('/knowledge')
  await go('/explore')
  const left = thread()
  expect(left[0]).toBe('Which rocks are red?')
  expect(left[1]).toMatch(/\(locallyStopped\)$/)

  // A new chat starts empty all the same, and Back leads to this one.
  await act(
    async () => void router.navigate('/explore/app-1', { state: NEW_CHAT }),
  )
  await settle()
  expect(thread()).toEqual([])
  await go('/knowledge')
  await go('/explore')
  expect(thread()).toEqual([])
  await go(-3)
  expect(address()).toBe('/explore')
  expect(thread()).toEqual(left)

  // Nothing of it is there for somebody else.
  await go('/knowledge')
  await act(async () => useAuthStore.setState({ token: 'another' }))
  await go('/explore')
  expect(thread()).toEqual([])
})
