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
  onCreateConversation: vi.fn(),
  onRenameConversation: vi.fn(),
  onDiscardConversationName: vi.fn(),
  onDeleteConversation: vi.fn(),
}
const failedNames = {}

function Page({ tab = 'workspace' }: { tab?: ExploreTab }) {
  const [, renderAgain] = React.useReducer((count: number) => count + 1, 0)
  const [activeTab, setActiveTab] = React.useState<ExploreTab>(tab)
  const [apps, setApps] = React.useState([app])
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
        failedConversationNames={failedNames}
        t={t}
        onTabChange={setActiveTab}
        {...handlers}
      />
      <button onClick={renderAgain}>Render the page again</button>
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
    'input[aria-label="explore.conversations.renameField"]',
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

it('lists links, so that an app or a conversation opens in another tab too', async () => {
  const links = () =>
    [...panel().querySelectorAll('a')].map((link) => link.getAttribute('href'))
  await render(<Page />)
  expect(links()).toEqual(['/explore?view=market', '/explore/app-1'])
  await click(tab('explore.tabs.topics'))
  expect(links()).toEqual(['/explore/app-1/c-1'])
})

it('has no tab without anything behind it', async () => {
  await render(<Page />)
  expect(
    [...panel().querySelectorAll('[role="tab"]')].map(
      ({ textContent }) => textContent,
    ),
  ).toEqual(['explore.tabs.workspace', 'explore.tabs.topics'])
})

it('leaves the panel as drawn while a name is typed in its row', async () => {
  await render(<Page tab="topics" />)
  expect(panel().textContent).toContain('First conversation')
  const settled = panelRenders()

  await click(
    panel().querySelector<HTMLElement>(
      'button[aria-label="explore.conversations.actions"]',
    )!,
  )
  await click(
    [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(
      (item) => item.textContent === 'explore.conversations.rename',
    )!,
  )
  expect(renameField()?.value).toBe('First conversation')
  await type(renameField()!, 'Renamed')
  expect(renameField()?.value).toBe('Renamed')
  expect(panelRenders()).toBe(settled)

  await act(async () => renameField()!.blur())
  expect(handlers.onRenameConversation).toHaveBeenCalledExactlyOnceWith(
    'c-1',
    'Renamed',
    'First conversation',
  )
})

it('draws the panel in place, with the page, outside the shell', async () => {
  await act(async () =>
    root.render(
      <MemoryRouter>
        <Page />
      </MemoryRouter>,
    ),
  )
  const aside = container.querySelector('aside')!
  expect(aside.parentElement?.className).toBe('h-full w-72 shrink-0')
  expect(aside.textContent).toContain('Field notes')
})
