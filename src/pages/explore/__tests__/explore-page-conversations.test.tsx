// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from 'vitest'
import { setProductLanguage } from '@/locales/i18n'
import { conversationAPI, type ConversationSession } from '@/api/conversation'
import { AppShell } from '@/components/layout/app-shell'
import { stubChatDOM } from '@/components/chat/__tests__/chat-dom'
import { toast } from '@/lib/toast'
import { chatKeys } from '@/hooks/use-chat-request'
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
    settings: { llmId: 'model@Vendor', tavilyApiKey: '' },
    loading: false,
    saving: false,
    saveSettings: () => undefined,
  },
  knowledge: { knowledgeBases: [], loadKnowledgeBases: () => undefined },
  rerank: [],
  models: { myLLMs: {}, modelRequest: { loading: false, error: null } },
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
vi.mock('@/components/chat/ChatSettingsPanel', () => ({
  ChatSettingsPanel: () => null,
  defaultChatSettings: {},
}))
// Code blocks and attachments pull antd-x modules Vitest cannot load.
vi.mock('@/components/patterns/chat/prompt-input-attachments', () => ({
  PromptInputAttachments: () => null,
}))
vi.mock('../components/explore-chat-answer', () => ({
  ExploreChatAnswer: ({
    content,
    references,
  }: {
    content: string
    references?: { id: string }[]
  }) => (
    <p
      data-answer-text
      data-source-ids={references?.map((item) => item.id).join(',')}
    >
      {content}
    </p>
  ),
}))
vi.mock('@/components/layout/sidebar-utilities', () => ({
  SidebarUtilities: () => null,
}))
vi.mock('@/components/layout/SidebarConversations', () => ({
  SidebarConversations: () => null,
}))

const { ExplorePage } = await import('../ExplorePage')
const { forgetThreads } = await import('../unfinished-threads')

/** One request to the service, answered as the test goes. */
interface Request {
  body: Parameters<typeof conversationAPI.completion>[0]
  say: (answer: string) => Promise<void>
  complete: () => Promise<void>
  fail: () => Promise<void>
}
const requests: Request[] = []
const latest = () => requests.at(-1)!
const sentTexts = () => latest().body.messages.map(({ content }) => content)

const history = (id: string): ConversationSession => ({
  id,
  name: id === 'c-2' ? 'Tides' : id === 'c-1' ? 'Rocks' : 'Birds',
  messages: [
    { role: 'assistant', content: 'Ask about the field notes.' },
    { role: 'user', id: 't1', content: `${id} first question` },
    { role: 'assistant', id: 't1', content: `${id} first answer` },
    { role: 'user', id: 't2', content: `${id} second question` },
    { role: 'assistant', id: 't2', content: `${id} second answer` },
    { role: 'user', id: 't3', content: `${id} third question` },
    { role: 'assistant', id: 't3', content: `${id} third answer` },
  ],
  reference: [],
})

let client: QueryClient
let host: HTMLDivElement
let root: Root
const settle = () =>
  act(async () => new Promise((done) => setTimeout(done, 40)))
const click = async (element: HTMLElement | null | undefined) => {
  if (!element) throw new Error('Nothing to click')
  await act(async () => element.click())
  await settle()
}
const named = (label: string, within: ParentNode = document) =>
  [...within.querySelectorAll<HTMLElement>('button,[role="menuitem"]')].filter(
    (element) =>
      (element.getAttribute('aria-label') ?? element.textContent) === label,
  )
const messages = () =>
  [...host.querySelectorAll('[data-message-role]')].map((row) => {
    const text = row.querySelector('p')?.textContent ?? row.textContent
    return text ?? ''
  })
const shown = (text: string) =>
  host.querySelector('[role="log"]')?.textContent?.includes(text) ?? false
const composer = () =>
  host.querySelector<HTMLTextAreaElement>('.chat-composer textarea')!
const type = (field: HTMLTextAreaElement | HTMLInputElement, text: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(
      Object.getPrototypeOf(field),
      'value',
    )!.set!.call(field, text)
    field.dispatchEvent(new Event('input', { bubbles: true }))
  })
const press = async (field: HTMLElement, key: string) => {
  await act(
    async () =>
      void field.dispatchEvent(
        new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
      ),
  )
  await settle()
}
const ask = async (text: string) => {
  await type(composer(), text)
  await press(composer(), 'Enter')
}
const rows = () =>
  [...host.querySelectorAll('[data-conversation]')].map(
    (row) => row.textContent,
  )
const row = (label: string) =>
  [...host.querySelectorAll<HTMLElement>('[data-conversation]')].find(
    (element) => element.textContent === label,
  )
const current = () =>
  host.querySelector('[data-conversation][aria-current="true"]')?.textContent
const open = async (label: string) => {
  await click(row(label))
  await settle()
}
const choose = async (label: string, action: string) => {
  await click(named(`Actions for ${label}`)[0])
  await click(named(action, document.querySelector('[role="menu"]')!)[0])
}
const dialog = () => document.querySelector<HTMLElement>('[role="alertdialog"]')

beforeEach(async () => {
  stubChatDOM()
  requests.length = 0
  vi.stubGlobal('matchMedia', (query: string) =>
    Object.assign(new EventTarget(), {
      matches:
        !query.includes('coarse') &&
        1280 >= (query === '(min-width: 64rem)' ? 1024 : 768),
    }),
  )
  useUIStore.setState({ sidebarCollapsed: false })
  await setProductLanguage('en-US')
  vi.spyOn(conversationAPI, 'getConversationPage').mockResolvedValue({
    sessions: [
      { id: 'c-1', name: 'Rocks', update_time: 300 },
      { id: 'c-2', name: 'Tides', update_time: 200 },
      { id: 'c-3', name: 'Birds', update_time: 100 },
    ],
    hasMore: false,
  })
  vi.spyOn(conversationAPI, 'getConversationDetail').mockImplementation(
    async (_app, id) => history(id),
  )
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
    const end = async (event: unknown) => {
      await write(event)
      await act(async () => stream.close())
      await settle()
    }
    requests.push({
      body,
      say: (answer) => write({ code: 0, data: { answer } }),
      complete: () => end({ code: 0, data: true }),
      fail: () => end({ code: 500, message: 'private detail', data: null }),
    })
    return new Response(
      new ReadableStream({
        start(controller) {
          stream = controller
        },
      }),
      { headers: { 'content-type': 'text/event-stream' } },
    )
  })
  vi.spyOn(toast, 'info')
  vi.spyOn(toast, 'error')
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/explore']}>
          <AppShell>
            <ExplorePage />
          </AppShell>
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  )
  await click(named('Topics').at(-1))
  await open('Rocks')
})
afterEach(async () => {
  await act(async () => root.unmount())
  forgetThreads()
  host.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('asking again', () => {
  it('offers it for answers to a question, not for the opening message', () => {
    expect(messages()).toHaveLength(7)
    expect(named('Regenerate')).toHaveLength(3)
  })

  it('asks first when later turns would go, and says how many', async () => {
    const before = messages()
    await click(named('Regenerate')[0])
    expect(dialog()!.textContent).toContain('Regenerate this reply?')
    expect(dialog()!.textContent).toContain('the 2 turns after it')
    await click(named('Cancel', dialog()!)[0])
    expect(dialog()).toBeNull()
    expect(requests).toHaveLength(0)
    expect(messages()).toEqual(before)

    await click(named('Regenerate')[1])
    expect(dialog()!.textContent).toContain('the turn after it')
    await click(named('Cancel', dialog()!)[0])

    // Nothing comes after the latest one.
    await click(named('Regenerate')[2])
    expect(dialog()).toBeNull()
    expect(requests).toHaveLength(1)
  })

  it('brings the later turns back when it is stopped, and then continues the thread the service kept', async () => {
    const before = messages()
    await click(named('Regenerate')[0])
    await click(named('Regenerate', dialog()!)[0])
    expect(latest().body.regenerate).toBe(true)
    expect(sentTexts()).toEqual([
      'Ask about the field notes.',
      'c-1 first question',
    ])
    expect(latest().body.messages.at(-1)?.id).toBe('t1')
    await latest().say('A new first answer')
    expect(shown('A new first answer')).toBe(true)
    expect(shown('c-1 third question')).toBe(false)

    expect(document.activeElement).toBe(composer())
    await press(composer(), 'Escape')
    expect(messages()).toEqual(before)
    expect(shown('A new first answer')).toBe(false)
    expect(toast.info).toHaveBeenCalledExactlyOnceWith(
      'There’s no new reply, so the conversation is back as it was.',
    )

    await ask('A fourth question')
    expect(latest().body.regenerate).toBe(false)
    expect(sentTexts()).toEqual([...before, 'A fourth question'])
  })

  it('brings them back when it fails, and says so', async () => {
    const before = messages()
    await click(named('Regenerate')[1])
    await click(named('Regenerate', dialog()!)[0])
    await latest().fail()
    expect(messages()).toEqual(before)
    expect(toast.error).toHaveBeenCalledExactlyOnceWith(
      expect.any(String),
      expect.objectContaining({
        description:
          'There’s no new reply, so the conversation is back as it was.',
      }),
    )
  })

  it('keeps the new answer, without the later turns, once it is complete', async () => {
    await click(named('Regenerate')[0])
    await click(named('Regenerate', dialog()!)[0])
    await latest().say('A new first answer')
    await latest().complete()
    expect(messages()).toHaveLength(3)
    expect(shown('A new first answer')).toBe(true)
    await ask('What next?')
    expect(latest().body.regenerate).toBe(false)
    expect(sentTexts()).toEqual([
      'Ask about the field notes.',
      'c-1 first question',
      'A new first answer',
      'What next?',
    ])
  })

  it('edits the newest question where it stands and sends it again', async () => {
    expect(named('Edit question')).toHaveLength(1)
    await click(named('Edit question')[0])
    const editor = host.querySelector<HTMLTextAreaElement>(
      '[data-question-editor] textarea',
    )!
    expect(editor.value).toBe('c-1 third question')
    await type(editor, 'A better question')
    await press(editor, 'Enter')
    expect(latest().body.regenerate).toBe(true)
    expect(sentTexts().slice(-2)).toEqual([
      'c-1 second answer',
      'A better question',
    ])
    expect(shown('c-1 third question')).toBe(false)
    expect(latest().body.messages.at(-1)?.id).toBe('t3')
    expect(document.activeElement).toBe(composer())

    // Stopped before a word: the new question stays, and the service, which
    // still holds the old one, gets the shown history with the next question.
    await press(composer(), 'Escape')
    expect(shown('A better question')).toBe(true)
    expect(shown('c-1 third question')).toBe(false)
    await ask('Something else')
    expect(latest().body.regenerate).toBe(true)
    expect(sentTexts().slice(-2)).toEqual([
      'c-1 second answer',
      'Something else',
    ])
    await latest().say('Fine')
    await latest().complete()
    await ask('And then?')
    expect(latest().body.regenerate).toBe(false)
  })
})

describe('a question about a selected passage', () => {
  const quoted = '> c-1 second answer\n\nWhy?'
  beforeEach(async () => {
    Range.prototype.getClientRects = () => [] as unknown as DOMRectList
    onTestFinished(() => {
      Reflect.deleteProperty(Range.prototype, 'getClientRects')
    })
    await open('Rocks')
    const answer = [...host.querySelectorAll('[data-answer-text]')].find(
      ({ textContent }) => textContent === 'c-1 second answer',
    )!
    document.getSelection()!.selectAllChildren(answer)
    await vi.waitFor(async () => {
      await settle()
      await click(named('Ask about this')[0])
    }, 5000)
    expect(document.activeElement).toBe(composer())
  })
  const card = () =>
    host.querySelector('.chat-composer .composer-quote:not([inert])')

  it('goes out with the quote, which stays when it is edited', async () => {
    expect(card()?.textContent).toBe('c-1 second answer')
    await ask('Why?')
    expect(sentTexts().at(-1)).toBe(quoted)
    expect(card()).toBeNull()
    const [bubble] = [...host.querySelectorAll('blockquote')]
    expect(bubble.textContent).toBe('c-1 second answer')
    await latest().say('Because')
    await latest().complete()

    await click(named('Edit question')[0])
    const editor = host.querySelector<HTMLTextAreaElement>(
      '[data-question-editor] textarea',
    )!
    expect(editor.value).toBe('Why?')
    await type(editor, 'Really?')
    await press(editor, 'Enter')
    expect(sentTexts().at(-1)).toBe('> c-1 second answer\n\nReally?')
  })

  it('waits in the queue with its quote and comes back with it', async () => {
    await click(named('Remove quote')[0])
    await ask('Q1')
    document
      .getSelection()!
      .selectAllChildren(host.querySelector('[data-answer-text]')!)
    await vi.waitFor(async () => {
      await settle()
      await click(named('Ask about this')[0])
    }, 5000)
    await ask('Why?')
    expect(card()).toBeNull()
    await click(named('Edit in the message box')[0])
    expect(card()).not.toBeNull()
    expect(composer().value).toBe('Why?')
    await press(composer(), 'Enter')
    await latest().say('A1')
    await latest().complete()
    expect(requests).toHaveLength(2)
    expect(sentTexts().at(-1)).toMatch(/^> .+\n\nWhy\?$/)
  })

  it('does not follow the reader into another conversation', async () => {
    await open('Tides')
    expect(card()).toBeNull()
    await ask('Why?')
    expect(sentTexts().at(-1)).toBe('Why?')
  })
})

describe('the queue', () => {
  const waiting = () =>
    [...host.querySelectorAll('.message-queue li:not([data-leaving]) [title]')]
      .map((item) => item.getAttribute('title'))
      .filter((title) => title?.startsWith('Q'))

  it('sends what was written meanwhile once the answer is complete', async () => {
    await ask('Q1')
    await latest().say('A1')
    await ask('Q2')
    await ask('Q3')
    expect(composer().value).toBe('')
    expect(requests).toHaveLength(1)
    expect(waiting()).toEqual(['Q2', 'Q3'])

    await type(composer(), 'Still writing')
    await latest().complete()
    expect(requests).toHaveLength(2)
    expect(sentTexts().slice(-3)).toEqual(['Q1', 'A1', 'Q2'])
    expect(waiting()).toEqual(['Q3'])
    expect(composer().value).toBe('Still writing')
  })

  it('waits when the answer is stopped, and goes on when told to', async () => {
    await ask('Q1')
    await latest().say('A1')
    await ask('Q2')
    await press(composer(), 'Escape')
    expect(requests).toHaveLength(1)
    expect(waiting()).toEqual(['Q2'])
    await click(named('Resume queue')[0])
    expect(sentTexts().at(-1)).toBe('Q2')
  })

  it('goes with the conversation it was written in', async () => {
    await ask('Q1')
    await ask('Q2')
    await open('Tides')
    expect(waiting()).toEqual([])
    expect(requests).toHaveLength(1)
  })
})

describe('the topic list', () => {
  it('keeps the active conversation when a refresh removes the pending deletion', async () => {
    const remove = vi
      .spyOn(conversationAPI, 'removeConversations')
      .mockRejectedValue(new Error('unexpected request'))
    await open('Birds')
    await choose('Tides', 'Delete')
    vi.mocked(conversationAPI.getConversationPage).mockResolvedValue({
      sessions: [
        { id: 'c-1', name: 'Rocks', update_time: 300 },
        { id: 'c-3', name: 'Birds', update_time: 100 },
      ],
      hasMore: false,
    })
    await act(async () =>
      client.refetchQueries({
        queryKey: chatKeys.dialogConversations('app-1'),
      }),
    )
    await settle()
    expect(rows()).toEqual(['Rocks', 'Birds'])
    await click(named('Delete', dialog()!)[0])
    expect(remove).not.toHaveBeenCalled()
    expect(current()).toBe('Birds')
    expect(document.activeElement).toBe(row('Birds'))
    expect(dialog()).toBeNull()
  })

  it('deletes after a question, at once, and opens the next conversation', async () => {
    let finish!: () => void
    const removal = vi
      .spyOn(conversationAPI, 'removeConversations')
      .mockReturnValue(
        new Promise((done) => (finish = () => done(undefined as never))),
      )
    await open('Tides')
    await choose('Tides', 'Delete')
    expect(dialog()!.textContent).toContain('Delete “Tides”?')
    expect(dialog()!.textContent).toContain('files uploaded to it')
    expect(removal).not.toHaveBeenCalled()

    await click(named('Delete', dialog()!)[0])
    expect(removal).toHaveBeenCalledExactlyOnceWith('app-1', ['c-2'])
    expect(rows()).toEqual(['Rocks', 'Birds'])
    expect(current()).toBe('Birds')
    expect(shown('c-3 first question')).toBe(true)
    expect(document.activeElement).toBe(row('Birds'))
    await act(async () => finish())
    await settle()
    expect(rows()).toEqual(['Rocks', 'Birds'])
  })

  it('leaves the focus in the question while the menu that opened it closes', async () => {
    // Longer than the frame in which the dialog takes the focus.
    const closing = () =>
      ({ finished: new Promise((done) => setTimeout(done, 60)) }) as never
    Element.prototype.getAnimations = function () {
      return this.getAttribute('role') === 'menu' ? [closing()] : []
    }
    onTestFinished(() => {
      Reflect.deleteProperty(Element.prototype, 'getAnimations')
    })
    await choose('Tides', 'Delete')
    await vi.waitFor(() =>
      expect(document.querySelector('[role="menu"]')).toBeNull(),
    )
    await settle()
    expect(document.activeElement).toBe(named('Cancel', dialog()!)[0])
  })

  it('puts the row back when it cannot be deleted', async () => {
    vi.spyOn(conversationAPI, 'removeConversations').mockRejectedValue(
      new Error('private detail'),
    )
    await choose('Birds', 'Delete')
    await click(named('Delete', dialog()!)[0])
    expect(rows()).toEqual(['Rocks', 'Tides', 'Birds'])
    // Another conversation was open, and still is.
    expect(current()).toBe('Rocks')
    expect(toast.error).toHaveBeenCalledExactlyOnceWith(
      'Couldn’t delete “Birds”. It’s back in the list.',
    )
  })

  it('falls back to the one before, and to a new chat after the last', async () => {
    vi.spyOn(conversationAPI, 'removeConversations').mockReturnValue(
      new Promise(() => {}),
    )
    await open('Birds')
    for (const [name, next] of [
      ['Birds', 'Tides'],
      ['Tides', 'Rocks'],
      ['Rocks', undefined],
    ] as const) {
      await choose(name, 'Delete')
      await click(named('Delete', dialog()!)[0])
      expect(current()).toBe(next)
    }
    expect(rows()).toEqual([])
    expect(document.activeElement?.textContent).toBe('New conversation')
    // A question can be asked right away.
    expect(host.querySelector('[data-explore-empty]')).not.toBeNull()
    expect(composer()).not.toBeNull()
  })

  it('shows a new name at once, in the list and the header', async () => {
    const renamed = vi
      .spyOn(conversationAPI, 'renameConversation')
      .mockReturnValue(new Promise(() => {}))
    await choose('Rocks', 'Rename')
    const field = host.querySelector<HTMLInputElement>(
      'input[aria-label="New name for Rocks"]',
    )!
    await type(field, 'Granite')
    await press(field, 'Enter')
    expect(renamed).toHaveBeenCalledExactlyOnceWith('app-1', 'c-1', 'Granite')
    expect(rows()).toEqual(['Granite', 'Tides', 'Birds'])
    expect(host.querySelector('h1')?.textContent).toBe('Granite')
  })

  it('restores the old name after a failure and keeps the typed one for another try', async () => {
    const renamed = vi
      .spyOn(conversationAPI, 'renameConversation')
      .mockRejectedValueOnce(new Error('private detail'))
      .mockReturnValue(new Promise(() => {}))
    await choose('Rocks', 'Rename')
    const field = () =>
      host.querySelector<HTMLInputElement>(
        'input[aria-label="New name for Rocks"]',
      )
    await type(field()!, 'Granite')
    await press(field()!, 'Enter')
    expect(host.querySelector('h1')?.textContent).toBe('Rocks')
    expect(toast.error).toHaveBeenCalledExactlyOnceWith(
      'Couldn’t rename the conversation. It’s still called “Rocks”.',
    )
    expect(field()!.value).toBe('Granite')
    expect(field()!.getAttribute('aria-invalid')).toBe('true')
    expect(document.activeElement).toBe(field())

    await press(field()!, 'Enter')
    expect(renamed).toHaveBeenCalledTimes(2)
    expect(rows()).toEqual(['Granite', 'Tides', 'Birds'])
  })
})

it('uses explicit sources while loading a new history and withholds unowned ones', async () => {
  vi.mocked(conversationAPI.getConversationDetail).mockResolvedValueOnce({
    ...history('c-2'),
    messages: [
      { role: 'user', content: 'One', id: 'a' },
      { role: 'assistant', content: 'First answer', id: 'a' },
      { role: 'user', content: 'Two', id: 'b' },
      {
        role: 'assistant',
        content: '',
        id: 'b',
        reference: { chunks: [{ id: 'direct', content: 'owned' }] },
      },
      { role: 'user', content: 'Three', id: 'c' },
      { role: 'assistant', content: '', id: 'c' },
    ],
    reference: ['first', 'duplicate', 'stale'].map((id) => ({
      chunks: [{ id, content: 'context' }],
    })),
  })
  await open('Tides')
  const attached = [...host.querySelectorAll('[data-source-ids]')].map((el) =>
    el.getAttribute('data-source-ids'),
  )
  expect(attached).toEqual(['first', 'direct', ''])
})

it('keeps a newly persisted empty conversation through a stale list and drops it after removal', async () => {
  const created = {
    id: 'saved-empty',
    name: 'Research',
    messages: [],
    reference: [],
    update_time: 400,
  }
  vi.spyOn(conversationAPI, 'createConversation').mockResolvedValue(created)
  const remove = vi
    .spyOn(conversationAPI, 'removeConversations')
    .mockResolvedValue(undefined)
  vi.mocked(conversationAPI.getConversationDetail).mockImplementation(
    async (_app, id) => (id === created.id ? created : history(id)),
  )
  await click(named('New conversation')[0])
  await vi.waitFor(() => expect(current()).toBe('Research'))
  expect(rows().filter((name) => name === 'Research')).toHaveLength(1)
  await open('Rocks')
  expect(rows().filter((name) => name === 'Research')).toHaveLength(1)
  await choose('Research', 'Delete')
  await click(named('Delete', dialog()!)[0])
  expect(remove).toHaveBeenCalledTimes(1)
  expect(remove.mock.calls[0][1]).toEqual(['saved-empty'])
  expect(rows()).not.toContain('Research')
  expect(current()).toBe('Rocks')
})
