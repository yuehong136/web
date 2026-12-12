// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { SidebarUtilities } from '@/components/layout/sidebar-utilities'
import { teamAPI } from '@/api/team'
import { useAuthStore } from '@/stores/auth'
import { autoSignInSuppressed } from '@/pages/auth/feishu/flow-storage'
import { setProductLanguage } from '@/locales/i18n'

vi.mock('@/api/team', () => ({ teamAPI: { listJoinedTeams: vi.fn() } }))

let container: HTMLDivElement
let root: Root
let client: QueryClient
const initialAuth = useAuthStore.getState()
const logout = vi.fn()
const flush = () => new Promise((resolve) => setTimeout(resolve, 10))

beforeEach(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  vi.stubGlobal('matchMedia', () =>
    Object.assign(new EventTarget(), { matches: true }),
  )
  vi.mocked(teamAPI.listJoinedTeams).mockReset().mockResolvedValue([])
  logout.mockReset().mockResolvedValue(undefined)
  sessionStorage.clear()
  useAuthStore.setState({
    isAuthenticated: true,
    user: { nickname: 'Admin' } as never,
    logout,
  })
  await setProductLanguage('en-US')
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  client.clear()
  container.remove()
  useAuthStore.setState(initialAuth, true)
  vi.unstubAllGlobals()
  await setProductLanguage('zh-CN')
})

it('keeps the sign-in page from signing straight back in after a sign-out', async () => {
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/home']}>
          <SidebarUtilities collapsed />
        </MemoryRouter>
      </QueryClientProvider>,
    )
    await flush()
  })
  const trigger = container.querySelector<HTMLButtonElement>(
    'button[aria-label="Account menu for Admin"]',
  )!
  await act(async () => {
    trigger.focus()
    trigger.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }),
    )
    await flush()
  })
  const signOut = Array.from(
    document.querySelectorAll<HTMLElement>('[role="menuitem"]'),
  ).find((item) => item.textContent?.trim() === 'Log out')!
  expect(autoSignInSuppressed()).toBe(false)
  await act(async () => {
    signOut.click()
    await flush()
  })
  expect(logout).toHaveBeenCalledOnce()
  expect(autoSignInSuppressed()).toBe(true)
})
