// @vitest-environment jsdom
import * as React from 'react'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import type { TFunction } from 'i18next'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { AppShell } from '@/components/layout/app-shell'
import { stubNativeDialog } from '@/components/ui/__tests__/native-dialog'
import { changeLanguage } from '@/locales/i18n'
import { useUIStore } from '@/stores'
import type { DialogApp } from '@/types/api'
import { ExploreSidebar, type ExploreTab } from '../explore-sidebar'

vi.mock('@/components/layout/sidebar-utilities', () => ({
  SidebarUtilities: () => <button>Account</button>,
}))
vi.mock('@/components/layout/SidebarConversations', () => ({
  SidebarConversations: () => null,
}))

const app = {
  id: 'app-1',
  name: 'Field notes',
  icon: '',
  status: '1',
} as DialogApp
const conversations = [
  { id: 'c-1', name: 'First conversation', update_time: 1 },
]
// Only the panel asks for its tab list's label, so this counts its renders.
const translate = vi.fn((key: string) => key)
const t = translate as unknown as TFunction
const panelRenders = () =>
  translate.mock.calls.filter(([key]) => key === 'explore.sidebar.navigation')
    .length
const paging = {
  hasMore: false,
  loading: false,
  failed: false,
  onLoadMore: () => undefined,
}
const handlers = {
  onDiscoverClick: vi.fn(),
  onAppSelect: vi.fn(),
  onCreateConversation: vi.fn(),
  onConversationSelect: vi.fn(),
  onDeleteConversation: vi.fn(async () => undefined),
  onConfirmRenameConversation: vi.fn(),
}

function Page({ tab = 'workspace' }: { tab?: ExploreTab }) {
  const [, renderAgain] = React.useReducer((count: number) => count + 1, 0)
  const [activeTab, setActiveTab] = React.useState<ExploreTab>(tab)
  const [apps, setApps] = React.useState([app])
  const [renaming, setRenaming] = React.useState<string | null>(null)
  const [name, setName] = React.useState('')
  const showTopics = React.useCallback(() => setActiveTab('topics'), [])
  const rename = React.useCallback((id: string, current: string) => {
    setRenaming(id)
    setName(current)
  }, [])
  return (
    <>
      <ExploreSidebar
        activeTab={activeTab}
        mode="chat"
        selectedApp={app.id}
        dialogApps={apps}
        dialogAppsLoading={false}
        dialogAppsError={null}
        dialogConversations={conversations}
        dialogConversationsLoading={false}
        dialogConversationsError={null}
        dialogConversationsPaging={paging}
        renamingConversationId={renaming}
        newConversationName={name}
        t={t}
        onTabChange={setActiveTab}
        onTopicsClick={showTopics}
        onRenameConversation={rename}
        onNewConversationNameChange={setName}
        // A new function on every render, as the page passes it.
        onCloseRenameConversation={() => setRenaming(null)}
        {...handlers}
      />
      <button onClick={renderAgain}>Render the page again</button>
      <button onClick={() => rename('c-1', 'First conversation')}>
        Rename the first conversation
      </button>
      <button
        onClick={() =>
          setApps([app, { ...app, id: 'app-2', name: 'Tide tables' }])
        }
      >
        Add an app
      </button>
    </>
  )
}

let container: HTMLDivElement
let root: Root
let native: ReturnType<typeof stubNativeDialog>
const render = (page: React.ReactNode) =>
  act(async () =>
    root.render(
      <MemoryRouter initialEntries={['/explore']}>
        <AppShell>{page}</AppShell>
      </MemoryRouter>,
    ),
  )
const click = (element: HTMLElement) => act(async () => element.click())
const type = (input: HTMLInputElement, value: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
const pageButton = (name: string) =>
  Array.from(
    container.querySelectorAll<HTMLButtonElement>(
      '[data-main-task-area] button',
    ),
  ).find((element) => element.textContent === name)!
const panel = () =>
  container.querySelector<HTMLElement>('[data-secondary-panel] aside')!
const tab = (key: string) =>
  Array.from(panel().querySelectorAll<HTMLButtonElement>('[role="tab"]')).find(
    (element) => element.textContent === key,
  )!
const renameField = () =>
  document.body.querySelector<HTMLInputElement>(
    'input[aria-label="explore.conversations.renameTitle"]',
  )

beforeEach(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  translate.mockClear()
  native = stubNativeDialog()
  vi.stubGlobal('matchMedia', (query: string) =>
    Object.assign(new EventTarget(), {
      matches: 1280 >= (query === '(min-width: 64rem)' ? 1024 : 768),
    }),
  )
  useUIStore.setState({ sidebarCollapsed: false })
  await changeLanguage('en-US')
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})
afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  native.restore()
  vi.unstubAllGlobals()
})

it('leaves the panel as drawn when the page renders again, and draws it for a change of its own', async () => {
  await render(<Page />)
  expect(panel().textContent).toContain('Field notes')
  const settled = panelRenders()
  for (let index = 0; index < 3; index += 1)
    await click(pageButton('Render the page again'))
  expect(panelRenders()).toBe(settled)

  await click(pageButton('Add an app'))
  expect(panel().textContent).toContain('Tide tables')
  expect(panelRenders()).toBe(settled + 1)

  await click(tab('explore.tabs.topics'))
  expect(tab('explore.tabs.topics').getAttribute('aria-selected')).toBe('true')
  expect(panel().textContent).toContain('First conversation')
  expect(panelRenders()).toBe(settled + 2)
})

it('leaves the panel as drawn while a conversation is renamed', async () => {
  await render(<Page tab="topics" />)
  expect(panel().textContent).toContain('First conversation')
  const settled = panelRenders()

  await click(pageButton('Rename the first conversation'))
  expect(renameField()?.value).toBe('First conversation')
  await type(renameField()!, 'Renamed')
  expect(renameField()?.value).toBe('Renamed')
  expect(panelRenders()).toBe(settled)
})

it('draws the panel in place, with the page, outside the shell', async () => {
  await act(async () => root.render(<Page />))
  const aside = container.querySelector('aside')!
  expect(aside.parentElement?.className).toBe('h-full w-72 shrink-0')
  expect(aside.textContent).toContain('Field notes')
})
