// @vitest-environment jsdom

import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type MockInstance,
} from 'vitest'
import {
  ApplicationCommandProvider,
  ProductCommandId,
  useApplicationCommands,
} from '@/lib/commands'
import {
  PlatformKind,
  PlatformProvider,
  type ApplicationComposition,
} from '@/platform'
import { agentAPI } from '@/api/agent'
import { conversationAPI } from '@/api/conversation'
import { mcpAPI } from '@/api/mcp'
import { chatKeys } from '@/hooks/use-chat-request'
import { useHomeActivity } from '@/lib/chat-runs/home-activity'
import { recentDestinations } from '@/lib/commands/recent-destinations'
import { useAuthStore } from '@/stores/auth'
import { useHomeStore } from '@/stores/home'
import { useUIStore } from '@/stores/ui'
import { setProductLanguage } from '@/locales/i18n'
import type { AgentListResponse } from '@/types/agent'
import type { DialogApp, UserInfo } from '@/types/api'

const apps = [
  {
    id: 'app-1',
    name: 'Explore fallback',
    description: '',
    icon: '',
    update_time: 2,
  },
  {
    id: 'app-2',
    name: 'Citation checks',
    description: 'Harness evals',
    icon: '',
    update_time: 1,
  },
] as unknown as DialogApp[]

vi.mock('@/hooks/use-dialog-apps', () => ({
  useDialogApps: () => ({ data: apps, isLoading: false }),
}))
vi.mock('@/hooks/use-knowledge-request', () => ({
  useFetchKnowledgeList: ({ keywords }: { keywords?: string }) => ({
    knowledgeBases: [
      { id: 'kb-1', name: 'Harness handbook', doc_num: 4 },
      { id: 'kb-2', name: 'Support FAQ', doc_num: 1 },
    ].filter((kb) =>
      keywords ? kb.name.toLowerCase().includes(keywords) : true,
    ),
    isLoading: false,
  }),
}))
vi.mock('@/hooks/use-chat-request', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-chat-request')>()),
  useFetchConversationsByDialog: () => ({ conversations: [] }),
}))

class TestResizeObserver implements ResizeObserver {
  disconnect = vi.fn()
  observe = vi.fn()
  unobserve = vi.fn()
}

const composition: ApplicationComposition = Object.freeze({
  platform: Object.freeze({
    kind: PlatformKind.WEB,
    capabilities: () =>
      Object.freeze({
        desktop: false,
        nativeMenu: false,
        updater: false,
        notifications: false,
        localAgent: false,
        pty: false,
        localMcp: false,
      }),
  }),
  commandSource: Object.freeze({ subscribe: () => () => {} }),
})

const Probe = () => {
  const { execute } = useApplicationCommands()
  const location = useLocation()
  return (
    <>
      <button
        id="open"
        type="button"
        onClick={() => void execute(ProductCommandId.OPEN_PALETTE)}
      >
        open
      </button>
      <input aria-label="Draft" />
      <output data-testid="location">
        {location.pathname + location.search}
      </output>
      <output data-testid="state">{JSON.stringify(location.state)}</output>
    </>
  )
}

let container: HTMLDivElement
let root: Root
let client: QueryClient
let agents: MockInstance<typeof agentAPI.listAgents>

beforeEach(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  globalThis.ResizeObserver = TestResizeObserver
  HTMLElement.prototype.scrollIntoView = vi.fn()
  await setProductLanguage('en-US')
  useHomeStore.getState().reset()
  useUIStore.setState({ sidebarCollapsed: false })
  recentDestinations.clear()
  useAuthStore.setState({ user: { id: 'u', tenant_id: 't' } as UserInfo })
  agents = vi
    .spyOn(agentAPI, 'listAgents')
    .mockResolvedValue({ canvas: [], total: 0 })
  vi.spyOn(mcpAPI, 'listServers').mockResolvedValue({
    mcp_servers: [
      { id: 'mcp 1', name: 'Tide gauge', description: 'Harbour levels' },
    ],
    total: 1,
  } as never)
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const now = Math.floor(Date.now() / 1000)
  const loaded = (
    sessions: { id: string; name: string; update_time: number }[],
    hasMore = false,
  ) => ({ pages: [{ sessions, hasMore }], pageParams: [1] })
  client.setQueryData(
    chatKeys.conversationsByDialog('app-1'),
    loaded([
      {
        id: 'c-1',
        name: 'How does Harness avoid forgetting?',
        update_time: now,
      },
      { id: 'c-2', name: 'hi', update_time: now - 60 },
    ]),
  )
  client.setQueryData(
    chatKeys.conversationsByDialog('app-2'),
    loaded([{ id: 'c-3', name: 'Harness benchmarks', update_time: now - 120 }]),
  )
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <PlatformProvider composition={composition}>
          <MemoryRouter initialEntries={['/knowledge']}>
            <ApplicationCommandProvider>
              <Probe />
            </ApplicationCommandProvider>
          </MemoryRouter>
        </PlatformProvider>
      </QueryClientProvider>,
    ),
  )
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  client.clear()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

const input = () =>
  document.querySelector<HTMLInputElement>('input[role="combobox"]')!
const headings = () =>
  Array.from(document.querySelectorAll('[data-command-heading]')).map(
    (heading) => heading.textContent,
  )
const rows = () =>
  Array.from(document.querySelectorAll('[role="option"]')).map((row) =>
    row.getAttribute('data-value'),
  )
const highlighted = () =>
  document
    .querySelector('[role="option"][data-highlighted]')
    ?.getAttribute('data-value')
const place = () =>
  container.querySelector('[data-testid="location"]')?.textContent
const press = (key: string, init: KeyboardEventInit = {}) =>
  act(async () => {
    input().dispatchEvent(
      new KeyboardEvent('keydown', { key, bubbles: true, ...init }),
    )
  })
const type = async (value: string) => {
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!
    setter.call(input(), value)
    input().dispatchEvent(new Event('input', { bubbles: true }))
  })
  // Knowledge keywords are debounced before the list query.
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 300))
  })
}
/** Until every list has answered the query. */
const answered = () =>
  vi.waitFor(() =>
    act(async () =>
      expect(document.querySelector('footer output')?.textContent).toBe(''),
    ),
  )
// The palette's code is fetched the first time it opens.
const paletteLoaded = () =>
  act(async () => {
    await vi.dynamicImportSettled()
  })
const open = async () => {
  await act(async () =>
    container.querySelector<HTMLButtonElement>('#open')!.click(),
  )
  await paletteLoaded()
}

describe('CommandPalette', () => {
  it('groups conversations, knowledge, apps and commands and highlights the match', async () => {
    await open()
    expect(headings()).toEqual([
      'Conversations',
      'Knowledge bases',
      'Apps',
      'Go to',
      'Commands',
    ])
    await type('harness')
    expect(headings()).toEqual(['Conversations', 'Knowledge bases', 'Apps'])
    const texts = Array.from(document.querySelectorAll('[role="option"]')).map(
      (item) => item.textContent,
    )
    expect(texts[0]).toContain('How does Harness avoid forgetting?')
    expect(texts[0]).toContain('Explore fallback')
    expect(texts[1]).toContain('Harness benchmarks')
    expect(texts).toContainEqual(expect.stringContaining('Harness handbook'))
    expect(texts).toContainEqual(expect.stringContaining('Citation checks'))
    expect(document.querySelector('[role="option"] mark')?.textContent).toBe(
      'Harness',
    )
  })

  it('finds conversations on pages that are not loaded, only while searching', async () => {
    const read = vi
      .spyOn(conversationAPI, 'getConversationPage')
      .mockResolvedValue({
        sessions: [{ id: 'c-90', name: 'Tide tables', update_time: 1 }],
        hasMore: false,
      })
    client.setQueryData(chatKeys.conversationsByDialog('app-1'), {
      pages: [
        {
          sessions: [{ id: 'c-1', name: 'Newest', update_time: 2 }],
          hasMore: true,
        },
      ],
      pageParams: [1],
    })
    await open()
    expect(read).not.toHaveBeenCalled()
    await type('tide')
    // Only the list that has more to it is read, and only once.
    expect(read).toHaveBeenCalledExactlyOnceWith(
      'app-1',
      expect.objectContaining({ page: 1, pageSize: 100 }),
    )
    expect(
      document.querySelector('[role="option"]')?.getAttribute('data-value'),
    ).toBe('conversation c-90')
    read.mockRestore()
  })

  it('moves with the arrow keys and opens a conversation in its app with Enter', async () => {
    await open()
    await type('harness')
    expect(highlighted()).toBe('conversation c-1')
    await press('ArrowDown')
    expect(highlighted()).toBe('conversation c-3')
    await press('Enter')
    expect(place()).toBe('/home/app-2/c-3')
    expect(document.querySelector('[data-command-palette]')).toBeNull()
  })

  it('does not take Space in the empty field for a choice', async () => {
    await open()
    expect(highlighted()).toBeTruthy()
    await press(' ')
    expect(place()).toBe('/knowledge')
    expect(document.querySelector('[data-command-palette]')).not.toBeNull()
  })

  it('offers nothing the previous person used', async () => {
    recentDestinations.remember('/settings/profile')
    await open()
    expect(headings()[0]).toBe('Recent')
    await act(async () =>
      useAuthStore.setState({ user: { id: 'v', tenant_id: 't' } as UserInfo }),
    )
    expect(headings()).not.toContain('Recent')
  })

  it('cycles the search scope with Tab and Shift+Tab', async () => {
    await open()
    await press('Tab')
    expect(headings()).toEqual(['Conversations'])
    expect(
      document.querySelector('[role="radio"][aria-checked="true"]')
        ?.textContent,
    ).toBe('Chats')
    await press('Tab', { shiftKey: true })
    await press('Tab', { shiftKey: true })
    expect(headings()).toEqual(['Go to', 'Commands'])
    await vi.waitFor(() => expect(document.activeElement).toBe(input()))
  })

  it('opens from a focused field with Ctrl+K but leaves other shortcuts to typing', async () => {
    const field = container.querySelector<HTMLInputElement>(
      'input[aria-label="Draft"]',
    )!
    field.focus()
    await act(async () => {
      field.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'b',
          ctrlKey: true,
          bubbles: true,
        }),
      )
    })
    expect(useUIStore.getState().sidebarCollapsed).toBe(false)
    expect(document.querySelector('[data-command-palette]')).toBeNull()
    await act(async () => {
      field.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'k',
          ctrlKey: true,
          bubbles: true,
        }),
      )
    })
    expect(document.querySelector('[data-command-palette]')).not.toBeNull()
    await vi.waitFor(() => expect(document.activeElement).toBe(input()))
  })

  it('leaves Ctrl+K to an editor that handled it', async () => {
    const field = container.querySelector<HTMLInputElement>(
      'input[aria-label="Draft"]',
    )!
    field.addEventListener('keydown', (event) => event.preventDefault())
    await act(async () => {
      field.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'k',
          ctrlKey: true,
          bubbles: true,
          cancelable: true,
        }),
      )
    })
    expect(document.querySelector('[data-command-palette]')).toBeNull()
  })

  it('finds settings pages by either language, whatever the interface speaks', async () => {
    await open()
    // The whole list of them is the settings menu's.
    expect(headings()).not.toContain('Settings')
    await type('密钥')
    expect(rows()).toEqual([
      'settings /settings/model-providers',
      'settings /settings/model-gateway',
      'settings /settings/api/keys',
      'ask',
    ])
    await type('reset password')
    expect(document.querySelector('[role="option"]')?.textContent).toBe(
      'User managementNeeds admin sign-in',
    )
    await press('Enter')
    expect(place()).toBe('/settings/admin')
  })

  it('leads with the pages visited and commands used last, until a query', async () => {
    await open()
    expect(headings()).not.toContain('Recent')
    await type('appearance')
    await press('Enter')
    await open()
    await type('dark theme')
    await press('Enter')

    await open()
    expect(headings()[0]).toBe('Recent')
    // This page is where one is already, so it is not offered.
    expect(rows().slice(0, 2)).toEqual(['theme dark', 'navigation /knowledge'])
    expect(
      rows().filter((row) => row === 'navigation /knowledge'),
    ).toHaveLength(1)
    await type('knowledge')
    expect(headings()).not.toContain('Recent')
  })

  it('finds agents and connectors by name and opens each', async () => {
    agents.mockResolvedValue({
      canvas: [
        {
          id: 'group',
          type: 'compilation_template_group',
          title: 'Tide template',
        },
        { id: 'a-1', title: { en: 'Tide watcher' }, description: '' },
        {
          id: 'p-1',
          title: 'Tide import',
          description: '',
          canvas_category: 'dataflow_canvas',
        },
      ],
      total: 2,
    } as unknown as AgentListResponse)
    await open()
    expect(agents).not.toHaveBeenCalled()
    await type('tide')
    await answered()
    expect(agents).toHaveBeenCalledWith(
      expect.objectContaining({
        canvas_category: 'agent_canvas,dataflow_canvas',
      }),
    )
    expect(headings()).toEqual(['Agents', 'Connectors'])
    expect(rows()).toEqual(['agent a-1', 'agent p-1', 'connector mcp 1', 'ask'])
    const click = (value: string) =>
      act(async () =>
        document.querySelector<HTMLElement>(`[data-value="${value}"]`)!.click(),
      )
    await click('agent p-1')
    expect(place()).toBe('/agent/p-1?category=dataflow_canvas')
    await open()
    await type('tide')
    await answered()
    await click('connector mcp 1')
    expect(place()).toBe('/settings/mcp?server=mcp%201')
  })

  describe('asking', () => {
    beforeEach(() => {
      useAuthStore.setState({
        user: { id: 'u', tenant_id: 't' } as UserInfo,
      })
      useHomeActivity.setState({ activity: null })
    })
    afterEach(() => useAuthStore.setState({ user: null }))
    const askRow = () =>
      document.querySelector<HTMLElement>('[data-value="ask"]')

    it('is offered last for anything typed, in every scope', async () => {
      await open()
      expect(askRow()).toBeNull()
      await type('harness')
      expect(rows().at(-1)).toBe('ask')
      expect(askRow()!.textContent).toBe('Ask Cairvo: harnessNew chat')
      expect(highlighted()).toBe('conversation c-1')
      await press('Tab', { shiftKey: true })
      expect(rows()).toEqual(['ask'])
      await type('   ')
      expect(askRow()).toBeNull()
    })

    it('is what Enter does when nothing matches, and leaves no trace', async () => {
      await open()
      await type('Will it rain on Friday?')
      await answered()
      expect(rows()).toEqual(['ask'])
      expect(headings()).toEqual(['Nothing found. You can ask instead'])
      expect(highlighted()).toBe('ask')
      await press('Enter')
      const question = useHomeStore.getState().question!
      expect(question).toEqual({
        id: expect.any(Number),
        text: 'Will it rain on Friday?',
        identity: 'u:t',
      })
      expect(place()).toBe('/home')
      // The visit names the question and does not carry its words.
      expect(
        container.querySelector('[data-testid="state"]')?.textContent,
      ).toBe(JSON.stringify({ question: question.id }))
      expect(document.querySelector('[data-command-palette]')).toBeNull()
      expect(JSON.stringify({ ...localStorage })).not.toContain('rain')
    })

    it('says that a running answer comes first', async () => {
      useHomeActivity.setState({ activity: 'running' })
      await open()
      await type('later')
      expect(askRow()!.textContent).toBe(
        'Ask Cairvo: laterGoes in the message box',
      )
    })

    it('gives way to a result that arrives late', async () => {
      let arrive!: (page: AgentListResponse) => void
      agents.mockReturnValue(
        new Promise((resolve) => {
          arrive = resolve
        }),
      )
      await open()
      await type('zebra')
      expect(headings()).toEqual(['Searching…'])
      expect(highlighted()).toBe('ask')
      await act(async () =>
        arrive({
          canvas: [{ id: 'z', title: 'Zebra', description: '' }],
          total: 1,
        } as unknown as AgentListResponse),
      )
      await answered()
      expect(rows()).toEqual(['agent z', 'ask'])
      expect(highlighted()).toBe('agent z')
    })

    it('stays chosen when a late result pushes it down', async () => {
      let arrive!: (page: AgentListResponse) => void
      agents.mockReturnValue(
        new Promise((resolve) => {
          arrive = resolve
        }),
      )
      await open()
      await type('password')
      const before = rows()
      expect(highlighted()).toBe(before[0])
      await press('ArrowUp')
      expect(highlighted()).toBe('ask')
      await act(async () =>
        arrive({
          canvas: [{ id: 'z', title: 'Password helper', description: '' }],
          total: 1,
        } as unknown as AgentListResponse),
      )
      await answered()
      expect(rows()).toEqual(['agent z', ...before])
      expect(highlighted()).toBe('ask')
      await press('Enter')
      expect(place()).toBe('/home')
    })

    it('waits for an IME to commit, by key and by pointer', async () => {
      await open()
      await type('yu')
      await act(async () =>
        input().dispatchEvent(
          new CompositionEvent('compositionstart', { bubbles: true }),
        ),
      )
      await press('Enter', { isComposing: true })
      await act(async () => askRow()!.click())
      expect(useHomeStore.getState().question).toBeNull()
      expect(place()).toBe('/knowledge')

      await act(async () =>
        input().dispatchEvent(
          new CompositionEvent('compositionend', { bubbles: true }),
        ),
      )
      await act(async () => askRow()!.click())
      expect(useHomeStore.getState().question?.text).toBe('yu')
    })
  })
})
