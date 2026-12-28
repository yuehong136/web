// @vitest-environment jsdom
import * as React from 'react'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { createMemoryRouter, Outlet } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { AppShell } from '@/components/layout/app-shell'
import {
  SettingsLayout,
  SettingsIndexRedirect,
} from '@/pages/settings/SettingsLayout'
import { useUIStore, useAuthStore } from '@/stores'
import { ManagedSecondaryNavigation } from '@/components/layout/workbench-navigation'
import { MemoryDetailLayout } from '@/pages/memory/MemoryDetailLayout'
import { ExploreSidebar } from '@/pages/explore/components/explore-sidebar'
import { MemoryRouter } from 'react-router'
import i18n from '@/locales/i18n'
import { supportedLocales } from '@/locales/locale-registry'
import { DetailTemplate } from '@/components/page-templates'
import { useSettingsCrumbs } from '@/pages/settings/use-settings-crumbs'
import { AvailableModels } from '@/pages/settings/model-providers/components/available-models'

vi.mock('@/hooks/use-llm-request', () => ({
  useFetchMyLLMs: () => ({ myLLMs: {} }),
  useFetchFactories: () => ({
    factories: [{ id: 'provider', name: 'Example provider', tags: 'LLM' }],
  }),
}))

vi.mock('@/hooks/use-pending-team-invitations', () => ({
  usePendingTeamInvitations: () => ({ pendingCount: 0 }),
}))
vi.mock('@/components/layout/SidebarConversations', () => ({
  SidebarConversations: () => null,
}))
vi.mock('@/components/memory/memory-recovery-notice', () => ({
  MemoryRecoveryNotice: () => null,
}))
vi.mock('@/hooks/use-memory', () => ({
  useMemoryDetail: () => ({
    data: { id: 'memory-one', name: 'Session memory', storage_type: 'table' },
    isLoading: false,
  }),
}))
// The memory menu asks what the bank can do; here it has not been told yet.
vi.mock('@/hooks/use-memory-revisions', () => ({
  useMemoryCapabilities: () => ({ data: undefined }),
}))
let root: Root
let container: HTMLDivElement
let phone = false

/** One data source: a settings page that names its own title. */
function SourceDetail() {
  const crumbs = useSettingsCrumbs({
    label: 'Data sources',
    to: '/settings/datasource',
  })
  return (
    <DetailTemplate title="Source entity" crumbs={crumbs}>
      <p>Source</p>
    </DetailTemplate>
  )
}
/** The place in the bar, as read: "Settings / Data sources". */
const place = () =>
  [
    ...container.querySelectorAll<HTMLAnchorElement>(
      'header nav[aria-label="Breadcrumb"] a',
    ),
  ].map((link) => `${link.textContent} ${link.getAttribute('href')}`)

beforeEach(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  vi.stubGlobal('matchMedia', (query: string) =>
    Object.assign(new EventTarget(), {
      matches: (query === '(width < 48rem)') === phone,
    }),
  )
  useUIStore.setState({
    sidebarCollapsed: false,
    contextSidebarCollapsed: false,
  })
  useAuthStore.setState({
    user: { nickname: 'Admin', email: 'admin@example.com' } as never,
    isAuthenticated: true,
  })
  await i18n.changeLanguage('en-US')
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})
afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  phone = false
  vi.unstubAllGlobals()
})
// The MCP page draws its own heading, so the layout heading is checked on a
// page whose title still comes from the settings layout.
const render = async (
  returnTo: string,
  pathname = '/settings/model-gateway',
) => {
  const router = createMemoryRouter(
    [
      {
        path: '/',
        element: (
          <AppShell>
            <Outlet />
          </AppShell>
        ),
        children: [
          {
            path: 'settings',
            element: <SettingsLayout />,
            children: [
              { index: true, element: <SettingsIndexRedirect /> },
              { path: 'mcp', element: <p>MCP servers content</p> },
              {
                path: 'model-gateway',
                element: <p>Model gateway content</p>,
              },
              { path: 'api/keys', element: <p>API keys content</p> },
              { path: 'api/docs', element: <p>API docs content</p> },
              { path: 'profile', element: <p>Profile page</p> },
              { path: 'datasource-detail', element: <SourceDetail /> },
            ],
          },
          { path: 'agent', element: <h1>Agent workspace</h1> },
          { path: 'home', element: <h1>Home workspace</h1> },
          {
            path: 'explore',
            element: (
              <ManagedSecondaryNavigation
                section="explore"
                title="Explore conversations"
                fallbackClassName="w-72"
              >
                <nav aria-label="Conversations">
                  <button>New conversation</button>
                </nav>
              </ManagedSecondaryNavigation>
            ),
          },
          {
            path: 'memory/:id',
            element: <MemoryDetailLayout />,
            children: [
              { index: true, element: <h1>Memory messages</h1> },
              { path: 'settings', element: <h1>Memory configuration</h1> },
            ],
          },
        ],
      },
    ],
    {
      initialEntries: [{ pathname, state: { returnTo } }],
    },
  )
  await act(async () => root.render(<RouterProvider router={router} />))
  return router
}
const click = (element: HTMLElement) => act(async () => element.click())
const button = (name: string) =>
  container.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)!
const openMenu = async (trigger: HTMLElement) => {
  await act(async () => {
    trigger.focus()
    trigger.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }),
    )
  })
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
}

it('keeps a fixed primary rail, collapses only the secondary panel, and restores the originating workspace', async () => {
  const router = await render('/agent')
  expect(
    container.querySelectorAll('[data-primary-navigation] nav a'),
  ).toHaveLength(4)
  expect(container.querySelectorAll('nav[aria-label="Settings"]')).toHaveLength(
    1,
  )
  expect(container.querySelectorAll('h1')).toHaveLength(1)
  expect(
    container
      .querySelector('[data-secondary-panel]')
      ?.getAttribute('data-collapsed'),
  ).toBe('false')
  await click(
    container.querySelector<HTMLElement>('a[href="/settings/profile"]')!,
  )
  expect(container.querySelector('h1')?.textContent).toBe('Profile')
  await click(button('Collapse secondary navigation'))
  expect(
    container.querySelectorAll('[data-primary-navigation] nav a'),
  ).toHaveLength(4)
  expect(
    container
      .querySelector('[data-secondary-panel]')
      ?.getAttribute('data-collapsed'),
  ).toBe('true')
  await click(button('Expand secondary navigation'))
  await click(container.querySelector<HTMLElement>('a[href="/agent"]')!)
  expect(router.state.location.pathname).toBe('/agent')
  expect(container.querySelector('[data-primary-navigation]')).toBeTruthy()
  expect(useUIStore.getState().sidebarCollapsed).toBe(false)
})

it('keeps one precise settings heading in the top bar through route, locale, and navigation changes', async () => {
  const router = await render('/home')
  const title = () => container.querySelector('header h1')?.textContent
  expect(title()).toBe('Model gateway')
  expect(place()).toEqual(['Settings /settings/profile'])
  await click(button('Collapse secondary navigation'))
  expect(title()).toBe('Model gateway')
  for (const [route, expected] of [
    ['api/keys', 'RAG API keys'],
    ['api/keys/', 'RAG API keys'],
    ['api/docs', 'API docs'],
    ['api/docs/', 'API docs'],
  ]) {
    await act(async () => router.navigate(`/settings/${route}`))
    expect(title()).toBe(expected)
    expect(container.querySelectorAll('h1')).toHaveLength(1)
  }
  await act(async () => i18n.changeLanguage('zh-CN'))
  expect(title()).toBe('API 文档')
  await act(async () => router.navigate('/home'))
  expect(container.querySelector('header h1')).toBeNull()
  expect(container.querySelector('h1')?.textContent).toBe('Home workspace')
})

it('leaves the breadcrumb out of a phone header, where the title needs the room', async () => {
  phone = true
  const router = await render('/home')
  expect(container.querySelector('header h1')?.textContent).toBe(
    'Model gateway',
  )
  expect(place()).toEqual([])
  await act(async () => router.navigate('/settings/datasource-detail'))
  expect(container.querySelectorAll('h1')).toHaveLength(1)
  expect(container.querySelector('h1')?.textContent).toBe('Source entity')
  // One data source is a level deeper: an arrow leads back to the list.
  expect(place()).toEqual([])
  expect(
    container
      .querySelector('header a[href="/settings/datasource"]')
      ?.getAttribute('aria-label'),
  ).toBe('Back to Data sources')
})

it('writes the place of a page that names its own title the same way', async () => {
  const router = await render('/home')
  const headingClass = container.querySelector('header h1')!.className
  await act(async () => router.navigate('/settings/datasource-detail/'))
  const heading = container.querySelector('header h1')!
  expect(container.querySelectorAll('h1')).toHaveLength(1)
  expect(heading.textContent).toBe('Source entity')
  expect(heading.className).toBe(headingClass)
  expect(place()).toEqual([
    'Settings /settings/profile',
    'Data sources /settings/datasource',
  ])
})

it('defaults Settings to Profile, preserves its return location, and orders account before workspace and administration', async () => {
  const router = await render('/agent', '/settings')
  expect(router.state.location.pathname).toBe('/settings/profile')
  expect(router.state.location.state).toEqual({ returnTo: '/agent' })
  const links = Array.from(
    container.querySelectorAll('nav[aria-label="Settings"] a'),
  ).map((a) => a.textContent)
  expect(links).toEqual([
    // Account, models, integrations, administration.
    'Profile',
    'Sign-in methods',
    'Appearance',
    'Model providers',
    'Model gateway',
    'Connectors · MCP',
    'Data sources',
    'Channels',
    'RAG API keys',
    'API docs',
    'Team',
    'User management',
    'Sign-in & sign-up',
    'Sandbox execution',
    'System status',
  ])
})

it('rejects an external return location when entering Settings', async () => {
  await render('//example.com', '/settings')
  expect(
    container.querySelector('[data-secondary-panel] a[href="/home"]')
      ?.textContent,
  ).toContain('Back to workspace')
})

it('offers one Settings entry in the account menu and puts appearance in a keyboard accessible submenu', async () => {
  const router = await render('/agent', '/home')
  await openMenu(button('Account menu for Admin'))
  const items = Array.from(document.querySelectorAll('[role="menuitem"]'))
  expect(items.some((item) => item.textContent === 'Profile')).toBe(false)
  expect(items.map((item) => item.textContent)).toContain(
    'Appearance and language',
  )
  const preferences = items.find(
    (item) => item.textContent === 'Appearance and language',
  )!
  await act(async () => {
    ;(preferences as HTMLElement).focus()
    preferences.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }),
    )
  })
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
  expect(
    Array.from(document.querySelectorAll('[role="menuitemradio"]')).map(
      (item) => item.textContent,
    ),
  ).toEqual([
    'Light',
    'Dark',
    'System',
    ...supportedLocales.map((locale) => locale.nativeLabel),
  ])
  await act(async () =>
    document.activeElement?.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    ),
  )
  await openMenu(button('Account menu for Admin'))
  await click(
    document.querySelector<HTMLElement>('[role="menuitem"][href="/settings"]')!,
  )
  expect(router.state.location.pathname).toBe('/settings/profile')
  expect(router.state.location.state).toEqual({ returnTo: '/home' })
})

it('closes the mobile drawer after selecting a route and restores its toggle focus', async () => {
  const router = await render('/home', '/settings')
  await click(button('Open navigation'))
  await act(async () => vi.dynamicImportSettled())
  const drawer = document.querySelector<HTMLElement>('[role="dialog"]')!
  expect(drawer.querySelector('nav[aria-label="Settings"]')).toBeTruthy()
  await click(
    drawer.querySelector<HTMLAnchorElement>('a[href="/settings/mcp"]')!,
  )
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
  expect(router.state.location.pathname).toBe('/settings/mcp')
  expect(document.querySelector('[role="dialog"]')).toBeNull()
  expect(document.activeElement).toBe(button('Open navigation'))
})

const filterMenu = async (scope: ParentNode, text: string) => {
  const field = scope.querySelector<HTMLInputElement>(
    'input[aria-label="Filter settings"]',
  )!
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(field, text)
    field.dispatchEvent(new Event('input', { bubbles: true }))
  })
  return field
}
const pressIn = (
  field: HTMLElement,
  key: string,
  init: KeyboardEventInit = {},
) =>
  act(async () => {
    field.dispatchEvent(
      new KeyboardEvent('keydown', { key, bubbles: true, ...init }),
    )
  })
const menuLinks = (scope: ParentNode) =>
  Array.from(scope.querySelectorAll('nav[aria-label="Settings"] a')).map(
    (link) => link.textContent,
  )

it('filters the settings menu by name or keyword and opens the first match', async () => {
  const router = await render('/home')
  await filterMenu(container, 'sign-in')
  expect(menuLinks(container)).toEqual(['Sign-in methods', 'Sign-in & sign-up'])
  const field = await filterMenu(container, '密钥')
  expect(menuLinks(container)).toEqual([
    'Model providers',
    'Model gateway',
    'RAG API keys',
  ])
  await filterMenu(container, 'no such page')
  expect(menuLinks(container)).toEqual([])
  expect(container.textContent).toContain('No matching settings')
  await pressIn(field, 'Enter')
  expect(router.state.location.pathname).toBe('/settings/model-gateway')

  await filterMenu(container, 'timezone')
  await pressIn(field, 'Enter', { isComposing: true })
  expect(router.state.location.pathname).toBe('/settings/model-gateway')
  await pressIn(field, 'Enter')
  expect(router.state.location.pathname).toBe('/settings/profile')
  expect(field.value).toBe('')
  expect(menuLinks(container)).toHaveLength(15)

  await filterMenu(container, 'timezone')
  await click(button('Clear'))
  expect(field.value).toBe('')
  expect(document.activeElement).toBe(field)
  expect(menuLinks(container)).toHaveLength(15)
})

it('filters the menu in the mobile drawer, where Escape clears before it closes', async () => {
  const router = await render('/home', '/settings')
  await click(button('Open navigation'))
  await act(async () => vi.dynamicImportSettled())
  const drawer = () => document.querySelector<HTMLElement>('[role="dialog"]')!
  const field = await filterMenu(drawer(), 'webhook')
  expect(menuLinks(drawer())).toEqual([])
  await pressIn(field, 'Escape')
  expect(drawer()).not.toBeNull()
  expect(menuLinks(drawer())).toHaveLength(15)
  await filterMenu(drawer(), 'density')
  await pressIn(field, 'Enter')
  expect(router.state.location.pathname).toBe('/settings/appearance')
  await vi.waitFor(() => expect(drawer()).toBeNull())
})

it('preserves detail route parameters when memory navigation is rendered outside the page outlet', async () => {
  const router = await render('/home', '/memory/memory-one')
  const panel = container.querySelector('[data-secondary-panel]')!
  expect(panel.querySelector('nav[aria-label="Session memory"]')).toBeTruthy()
  const settings = panel.querySelector<HTMLAnchorElement>(
    'a[href="/memory/memory-one/settings"]',
  )!
  expect(settings).toBeTruthy()
  await click(settings)
  expect(router.state.location.pathname).toBe('/memory/memory-one/settings')
  expect(container.querySelector('h1')?.textContent).toBe(
    'Memory configuration',
  )
  expect(
    container.querySelectorAll('nav[aria-label="Session memory"]'),
  ).toHaveLength(1)
})

it('keeps secondary destinations in More and routes feature navigation into the shared panel', async () => {
  const router = await render('/home')
  await openMenu(button('More'))
  expect(
    Array.from(document.querySelectorAll('[role="menuitem"]')).map(
      (item) => item.textContent,
    ),
  ).toEqual([
    'Search',
    'Skill library',
    'Memory',
    'Studio',
    'Creative Studio',
    'Images',
    'Videos',
    'Tools',
    'Connectors',
  ])
  await act(async () => {
    document.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    )
    await router.navigate('/explore')
  })
  expect(
    container.querySelector(
      '[data-secondary-panel] nav[aria-label="Conversations"]',
    ),
  ).toBeTruthy()
  expect(
    container.querySelectorAll('nav[aria-label="Conversations"]'),
  ).toHaveLength(1)
  await click(button('Collapse secondary navigation'))
  expect(container.querySelector('nav[aria-label="Conversations"]')).toBeNull()
})

it('saves the name being typed when the secondary navigation is collapsed over it', async () => {
  const rename = vi.fn()
  await act(async () =>
    root.render(
      <MemoryRouter initialEntries={['/explore']}>
        <AppShell>
          <ExploreSidebar
            activeTab="topics"
            mode="chat"
            selectedApp="fixture"
            dialogApps={[]}
            dialogAppsLoading={false}
            dialogAppsError={null}
            dialogConversations={[
              { id: 'one', name: 'Fixture conversation', update_time: 1 },
            ]}
            dialogConversationsLoading={false}
            dialogConversationsError={null}
            dialogConversationsPaging={{
              hasMore: false,
              loading: false,
              failed: false,
              onLoadMore: vi.fn(),
            }}
            failedConversationNames={{}}
            t={i18n.t.bind(i18n)}
            onTabChange={vi.fn()}
            onCreateConversation={vi.fn()}
            onRenameConversation={rename}
            onDiscardConversationName={vi.fn()}
            onDeleteConversation={vi.fn()}
          />
        </AppShell>
      </MemoryRouter>,
    ),
  )
  await click(
    container.querySelector<HTMLElement>(
      'button[aria-label="Actions for Fixture conversation"]',
    )!,
  )
  await click(
    [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(
      (item) => item.textContent === 'Rename',
    )!,
  )
  const field = container.querySelector<HTMLInputElement>(
    'input[aria-label="New name for Fixture conversation"]',
  )!
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(field, 'Renamed')
    field.dispatchEvent(new Event('input', { bubbles: true }))
  })
  // The shortcut: nothing takes the focus from the field first.
  await act(async () => useUIStore.getState().setSidebarCollapsed(true))
  expect(field.isConnected).toBe(false)
  expect(rename).toHaveBeenCalledExactlyOnceWith(
    'one',
    'Renamed',
    'Fixture conversation',
  )
})

it('adds a model provider through an explicit accessible action', async () => {
  const add = vi.fn()
  await act(async () => root.render(<AvailableModels handleAddModel={add} />))
  expect(container.textContent).toContain('Available providers')
  const action = Array.from(
    container.querySelectorAll<HTMLButtonElement>('button'),
  ).find((element) => element.textContent === 'Add')!
  expect(action).toBeTruthy()
  await click(action)
  expect(add).toHaveBeenCalledExactlyOnceWith('Example provider')
})
