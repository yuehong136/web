import { act, useEffect, useState, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { stubChatDOM } from '@/components/chat/__tests__/chat-dom'
import { setProductLanguage } from '@/locales/i18n'
import { useHomeStore } from '@/stores/home'
import { HomeComposer } from '../home-composer'

const queries = vi.hoisted(() => ({
  connectors: vi.fn(),
  apps: vi.fn(),
  history: vi.fn(),
}))
vi.mock('@/hooks/use-mcp-request', () => ({
  useFetchMCPServers: queries.connectors,
}))
vi.mock('@/hooks/use-dialog-apps', () => ({
  useDialogApps: queries.apps,
  useDialogAppById: (id: string | null) => ({
    app: apps.find((app) => app.id === id),
  }),
}))
vi.mock('@/hooks/use-chat-request', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-chat-request')>()),
  useFetchConversationsByDialog: (id: string) => ({
    paging: {
      hasMore: false,
      loading: false,
      failed: false,
      onLoadMore: () => undefined,
    },
    ...queries.history(id),
  }),
}))
vi.mock('@/hooks/use-conversation-titles', () => ({
  useConversationTitles: () => ({
    lists: [],
    isSearching: false,
    isError: false,
    retries: [],
  }),
}))
vi.mock('@/hooks/use-model-provider-request', () => ({
  useDefaultModelReference: () => ({
    reference: 'default',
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
vi.mock('@/components/chat/ChatModelSelector', () => ({
  ChatModelSelector: () => null,
}))

const servers = [
  {
    id: 'one',
    name: 'Reports',
    server_type: 'sse',
    url: 'https://fixture.invalid/?token=hidden',
    description: 'Library data',
  },
  {
    id: 'two',
    name: 'References',
    server_type: 'http',
    url: 'https://fixture.invalid',
  },
]
const apps = [
  { id: 'library', name: 'Librarian', status: '1', llm_id: 'library-model' },
  { id: 'catalog', name: 'Catalog', status: '1', llm_id: 'catalog-model' },
  { id: 'archived', name: 'Archived', status: '0' },
]
const sessions = [
  { id: 'previous', name: 'Research', update_time: 1710000000 },
  { id: 'current', name: 'Review', update_time: 1720000000 },
  { id: 'unnamed', name: '    ', update_time: 1700000000 },
  { id: '', name: 'No stable id', update_time: 1730000000 },
]

const onSend = vi.fn()
let host: HTMLDivElement
let root: Root

function Composer({
  locked,
  placement = 'welcome',
}: {
  locked: boolean
  placement?: 'welcome' | 'conversation'
}) {
  const [value, onChange] = useState('')
  const { pathname } = useLocation()
  return (
    <>
      <output>{pathname}</output>
      <HomeComposer
        value={value}
        onChange={onChange}
        onSend={onSend}
        request={locked ? { phase: 'preparing' } : { phase: 'idle' }}
        placement={placement}
      />
    </>
  )
}
function Go({ to }: { to: string }) {
  const navigate = useNavigate()
  useEffect(() => void navigate(to), [navigate, to])
  return null
}
const show = (composer: ReactNode) =>
  act(async () =>
    root.render(
      <MemoryRouter initialEntries={['/home']}>{composer}</MemoryRouter>,
    ),
  )
const render = (locked = false) => show(<Composer locked={locked} />)
const place = () => host.querySelector('output')?.textContent
const panel = () => document.querySelector<HTMLElement>('[data-home-picker]')
const trigger = () =>
  host.querySelector<HTMLButtonElement>(
    'button[aria-label="Select connectors or apps"]',
  )!
const input = () => host.querySelector('textarea')!
const search = () =>
  panel()!.querySelector<HTMLInputElement>('input[type="search"]')!
const history = () =>
  panel()!.querySelector<HTMLButtonElement>('[data-picker-history="library"]')!
const item = (text: string) => {
  const candidate = [...panel()!.querySelectorAll('button, button span')]
    .find((el) => el.textContent?.trim() === text)
    ?.closest('button')
  expect(candidate, text).toBeTruthy()
  return candidate!
}

async function settle() {
  await act(async () => vi.dynamicImportSettled())
}
async function click(button: HTMLElement) {
  await act(async () => button.click())
  await settle()
}
async function fill(
  field: HTMLTextAreaElement | HTMLInputElement,
  value: string,
  cursor = value.length,
) {
  await act(async () => {
    const prototype =
      field instanceof HTMLTextAreaElement
        ? HTMLTextAreaElement.prototype
        : HTMLInputElement.prototype
    Object.getOwnPropertyDescriptor(prototype, 'value')!.set!.call(field, value)
    field.setSelectionRange(cursor, cursor)
    field.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await settle()
}
async function press(
  element: HTMLElement,
  key: string,
  extra: KeyboardEventInit = {},
) {
  await act(async () => {
    element.dispatchEvent(
      new KeyboardEvent('keydown', {
        key,
        bubbles: true,
        cancelable: true,
        ...extra,
      }),
    )
  })
  await settle()
}

beforeEach(async () => {
  stubChatDOM()
  vi.clearAllMocks()
  queries.connectors.mockReturnValue({ data: { mcp_servers: servers } })
  queries.apps.mockReturnValue({ data: apps })
  queries.history.mockReturnValue({ conversations: sessions })
  await setProductLanguage('en-US')
  useHomeStore.getState().reset()
  useHomeStore.getState().setSelectedModelId('default')
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await render()
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  useHomeStore.getState().reset()
  vi.unstubAllGlobals()
  expect(onSend).not.toHaveBeenCalled()
})

it('mounts only the active section, without requests for hovering or inactive apps', async () => {
  expect(queries.connectors).not.toHaveBeenCalled()
  expect(queries.apps).not.toHaveBeenCalled()
  expect(trigger().getAttribute('aria-expanded')).toBe('false')
  await click(trigger())
  expect(trigger().getAttribute('aria-expanded')).toBe('true')
  expect(panel()?.closest('form')).toBeNull()
  expect(panel()?.textContent).not.toContain('token=hidden')
  expect(queries.connectors).toHaveBeenCalled()
  expect(queries.apps).not.toHaveBeenCalled()
  await click(item('Apps'))
  expect(queries.apps).toHaveBeenCalled()
  expect(panel()?.textContent).not.toContain('Archived')
  const app = item('Librarian')
  await act(async () => {
    app.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))
    app.focus()
  })
  expect(queries.history).not.toHaveBeenCalled()
  await click(app)
  expect(useHomeStore.getState()).toMatchObject({
    selectedAppIds: ['library'],
    selectedModelId: 'library-model',
  })
  await click(trigger())
  await click(item('Librarian'))
  expect(useHomeStore.getState()).toMatchObject({
    selectedAppIds: [],
    selectedModelId: 'default',
  })
})

it('removes just the pending @, respects IME and toggles several connectors without sending', async () => {
  await fill(input(), 'Write tail')
  await fill(input(), 'Write @tail', 7)
  await fill(search(), 'ＬＩＢＲＡＲＹ Reports')
  expect(panel()!.querySelectorAll('[data-picker-item]')).toHaveLength(1)
  await press(search(), 'Enter', { isComposing: true })
  await press(search(), 'Enter', { keyCode: 229 })
  await press(search(), 'Enter', { repeat: true })
  expect(useHomeStore.getState().selectedMCPIds).toEqual([])
  expect(input().value).toBe('Write @tail')
  await press(search(), 'Enter')
  expect(input().value).toBe('Write tail')
  expect(useHomeStore.getState().selectedMCPIds).toEqual(['one'])
  await fill(search(), '')
  await press(search(), 'ArrowDown')
  expect(document.activeElement?.textContent).toContain('Reports')
  await press(document.activeElement as HTMLElement, 'ArrowDown')
  expect(document.activeElement?.textContent).toContain('References')
  await click(document.activeElement as HTMLElement)
  expect(useHomeStore.getState().selectedMCPIds).toEqual(['one', 'two'])
  await click(item('Done'))
  expect(trigger().getAttribute('aria-expanded')).toBe('false')
})

it('leaves an uncommitted marker literal after cancel, even when manually reopening', async () => {
  await fill(input(), 'me@example.test')
  expect(panel()).toBeNull()
  await fill(input(), 'pasted text @')
  expect(panel()).toBeNull()
  await fill(input(), 'Read @x')
  await fill(input(), 'Read @')
  expect(panel()).toBeNull()
  await fill(input(), '')
  await fill(input(), '@')
  await press(search(), 'Escape')
  expect(trigger().getAttribute('aria-expanded')).toBe('false')
  await click(trigger())
  await click(item('Apps'))
  await click(item('Catalog'))
  expect(input().value).toBe('@')
})

it('allows @ to replace selected text, preserving the suffix and any earlier @', async () => {
  await fill(input(), 'Read @one previous text')
  await fill(input(), 'Read @one @ text', 11)
  await click(item('Apps'))
  await click(item('Librarian'))
  expect(input().value).toBe('Read @one  text')
})

it('drills into history and changes threads on the same app without toggling it off', async () => {
  await click(trigger())
  await click(item('Apps'))
  await fill(search(), 'librarian')
  await press(item('Librarian'), 'ArrowRight')
  expect(queries.history).toHaveBeenCalledWith('library')
  expect(panel()?.textContent).not.toContain('No stable id')
  expect(panel()?.textContent).toContain('Untitled conversation')
  await fill(search(), 'review')
  await press(search(), 'Escape')
  expect(search().value).toBe('librarian')
  expect(document.activeElement).toBe(history())
  await click(history())
  await fill(search(), 'research')
  await press(search(), 'Enter')
  expect(place()).toBe('/home/library/previous')
  await click(trigger())
  await click(history())
  expect(
    panel()!.querySelector('[aria-current="true"]')?.textContent,
  ).toContain('Research')
  await fill(search(), 'review')
  await press(search(), 'Enter')
  expect(place()).toBe('/home/library/current')
  await click(trigger())
  await click(history())
  await click(item('Start a new conversation'))
  expect(place()).toBe('/home')
})

it('leaves an open conversation for whatever else is chosen', async () => {
  const openConversation = async () => {
    await click(trigger())
    await click(item('Apps'))
    await click(history())
    await click(item('Research'))
    expect(place()).toBe('/home/library/previous')
  }
  await openConversation()
  await click(trigger())
  await click(item('Catalog'))
  expect(place()).toBe('/home')
  expect(useHomeStore.getState().selectedAppIds).toEqual(['catalog'])

  await openConversation()
  await click(trigger())
  await click(item('Librarian'))
  expect(place()).toBe('/home')
  expect(useHomeStore.getState().selectedAppIds).toEqual([])
})

it('keeps failed connector, app and history loads retryable inside the picker', async () => {
  const retry = vi.fn()
  const failure = {
    isError: true,
    error: new Error('PRIVATE_DETAIL'),
    refetch: retry,
  }
  queries.connectors.mockReturnValue(failure)
  queries.apps.mockReturnValue(failure)
  queries.history.mockReturnValue({ ...failure, conversations: [] })
  await click(trigger())
  expect(panel()?.textContent).not.toContain('Add connectors in Settings')
  await click(item('Retry'))
  await click(item('Apps'))
  expect(panel()?.textContent).not.toContain('No apps available')
  await click(item('Retry'))
  queries.apps.mockReturnValue({ data: apps })
  await fill(search(), 'library')
  await fill(search(), '')
  await click(history())
  expect(panel()?.textContent).not.toContain('PRIVATE_DETAIL')
  expect(panel()?.textContent).not.toContain('No conversation history')
  await click(item('Retry'))
  expect(retry).toHaveBeenCalledTimes(3)
  await click(item('Start a new conversation'))
  expect(useHomeStore.getState().selectedAppIds).toEqual(['library'])
  expect(place()).toBe('/home')
})

it('restores focus when a reopened thread remounts the composer and respects an existing focus', async () => {
  await click(trigger())
  await click(item('Apps'))
  await click(history())
  await click(item('Research'))
  await show(<Composer key="docked" locked={false} placement="conversation" />)
  expect(document.activeElement).toBe(input())
  const outside = document.createElement('button')
  document.body.append(outside)
  try {
    outside.focus()
    await show(
      <>
        <Go to="/home/library/current" />
        <Composer key="docked" locked={false} placement="conversation" />
      </>,
    )
    expect(place()).toBe('/home/library/current')
    expect(document.activeElement).toBe(outside)
  } finally {
    outside.remove()
  }
})

it('keeps no-match and unconfigured states distinct, and ignores Enter with no result', async () => {
  queries.connectors.mockReturnValue({ data: { mcp_servers: [] } })
  await click(trigger())
  expect(panel()?.querySelector('a')?.textContent).toBe(
    'Add connectors in Settings',
  )
  await fill(search(), 'nothing')
  expect(panel()?.querySelector('a')).toBeNull()
  expect(panel()?.textContent).toContain('No matching connectors')
  await click(item('Apps'))
  await click(history())
  await fill(search(), 'nothing')
  await press(search(), 'Enter')
  expect(panel()?.textContent).toContain('No matching conversations')
  expect(useHomeStore.getState().selectedAppIds).toEqual([])
  expect(place()).toBe('/home')
})

it('closes an open picker when a pending run locks the scope and never reopens it on unlock', async () => {
  await click(trigger())
  await render(true)
  expect(trigger().disabled).toBe(true)
  expect(trigger().getAttribute('aria-expanded')).toBe('false')
  await fill(input(), '@')
  expect(trigger().getAttribute('aria-expanded')).toBe('false')
  await render()
  expect(trigger().getAttribute('aria-expanded')).toBe('false')
  expect(input().value).toBe('@')
})
