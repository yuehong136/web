import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, afterEach, expect, it, vi } from 'vitest'
import { AppShell } from '@/components/layout/app-shell'
import { WorkbenchNavigationProvider } from '@/components/layout/workbench-navigation'
import {
  rememberHomePlace,
  useHomeActivity,
} from '@/lib/chat-runs/home-activity'
import { useHomeStore } from '@/stores/home'
import { useUIStore } from '@/stores/ui'
import type { DialogApp } from '@/types/api'
import { stubChatDOM } from '@/components/chat/__tests__/chat-dom'
import { changeLanguage } from '@/locales/i18n'

vi.mock('../sidebar-utilities', () => ({
  SidebarUtilities: () => <button>Account</button>,
}))
vi.mock('../SidebarConversations', () => ({
  SidebarConversations: () => <div>Real app conversations</div>,
}))
let host: HTMLDivElement
let root: Root
beforeEach(async () => {
  await changeLanguage('en-US')
  stubChatDOM()
  vi.stubGlobal('matchMedia', () => ({
    matches: true,
    addEventListener() {},
    removeEventListener() {},
  }))
  useHomeStore.getState().reset()
  useUIStore.getState().setSidebarCollapsed(false)
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.unstubAllGlobals()
})

it('keeps the Home panel before an app is chosen and swaps in app conversations without changing the saved preference', async () => {
  await act(async () =>
    root.render(
      <MemoryRouter initialEntries={['/home']}>
        <WorkbenchNavigationProvider>
          <AppShell>
            <input aria-label="Draft" defaultValue="Keep this draft" />
          </AppShell>
        </WorkbenchNavigationProvider>
      </MemoryRouter>,
    ),
  )
  const draft = host.querySelector('input')
  const panel = () => host.querySelector('[data-secondary-panel]')!
  // No layout jump: the panel stays with its app prompt.
  expect(panel().getAttribute('data-collapsed')).toBe('false')
  expect(panel().textContent).toContain(
    'Choose an app to start a conversation.',
  )
  const app = { id: 'app', name: 'Research', llm_id: 'model' } as DialogApp
  await act(async () => useHomeStore.getState().selectApp(app))
  expect(panel().getAttribute('data-collapsed')).toBe('false')
  expect(host.textContent).toContain('Real app conversations')
  expect(host.querySelector('input')).toBe(draft)
  await act(async () => useHomeStore.getState().removeApp())
  expect(panel().getAttribute('data-collapsed')).toBe('false')
  expect(host.textContent).not.toContain('Real app conversations')
  expect(useUIStore.getState().sidebarCollapsed).toBe(false)
})

it('leads back to where Home was left, and never out of the open conversation', async () => {
  const mount = (entry: string) =>
    act(async () =>
      root.render(
        <MemoryRouter key={entry} initialEntries={[entry]}>
          <WorkbenchNavigationProvider>
            <AppShell>Page</AppShell>
          </WorkbenchNavigationProvider>
        </MemoryRouter>,
      ),
    )
  const leadsTo = (label: string) =>
    host.querySelector(`nav a[aria-label="${label}"]`)?.getAttribute('href')
  rememberHomePlace('/home/app-1/one')
  await mount('/explore/app-2/two')
  expect(leadsTo('Home')).toBe('/home/app-1/one')
  expect(leadsTo('Explore')).toBe('/explore/app-2/two')
  await mount('/home/app-1/one')
  expect(leadsTo('Home')).toBe('/home/app-1/one')
  expect(leadsTo('Explore')).toBe('/explore')
  rememberHomePlace('/home')
})

it('marks the Home entry with what its conversation is doing, in words too', async () => {
  await act(async () =>
    root.render(
      <MemoryRouter initialEntries={['/explore']}>
        <WorkbenchNavigationProvider>
          <AppShell>Explore</AppShell>
        </WorkbenchNavigationProvider>
      </MemoryRouter>,
    ),
  )
  const link = host.querySelector<HTMLAnchorElement>(
    'nav a[aria-label="Home"]',
  )!
  const state = () => ({
    mark: host.querySelector<HTMLElement>('[data-home-activity]')?.dataset
      .homeActivity,
    description: document.getElementById(
      link.getAttribute('aria-describedby') ?? '',
    )?.textContent,
  })
  const idle = { mark: undefined, description: undefined }
  expect(state()).toEqual(idle)
  for (const [activity, description] of [
    ['running', 'Writing a reply'],
    ['ready', 'New reply'],
    ['interrupted', 'The reply didn’t finish'],
  ] as const) {
    await act(async () => useHomeActivity.setState({ activity }))
    expect(state()).toEqual({ mark: activity, description })
  }
  await act(async () => useHomeActivity.setState({ activity: null }))
  expect(state()).toEqual(idle)
  // The name of the entry never changes under the reader.
  expect(link.getAttribute('aria-label')).toBe('Home')
})
