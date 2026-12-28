// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { APIError } from '@/api/client-types'
import type { LoginIdentities, LoginOptions } from '@/api/web-login'
import { ROUTES } from '@/constants'
import { setProductLanguage } from '@/locales/i18n'
import { useAuthStore } from '@/stores/auth'
import { LoginMethodsPage } from '..'

const mocks = vi.hoisted(() => ({
  getOptions: vi.fn(),
  getIdentities: vi.fn(),
  unlinkIdentity: vi.fn(),
  startFeishuFlow: vi.fn(),
  forget: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
}))
vi.mock('@/api/web-login', () => ({
  webLoginAPI: {
    getOptions: mocks.getOptions,
    getIdentities: mocks.getIdentities,
    unlinkIdentity: mocks.unlinkIdentity,
  },
}))
vi.mock('@/pages/auth/feishu/start-feishu', () => ({
  startFeishuFlow: mocks.startFeishuFlow,
}))
vi.mock('@/pages/auth/feishu/flow-storage', () => ({
  forgetFeishuAccount: mocks.forget,
}))
vi.mock('@/lib/toast', () => ({
  toast: { success: mocks.success, error: mocks.error },
}))

let root: Root
let container: HTMLDivElement
let client: QueryClient
let identities: LoginIdentities

const feishuOptions: LoginOptions = {
  password: { enabled: true, registration: false },
  feishu: { enabled: true, domain: 'feishu', registration: 'approval' },
}
const FEISHU_UA =
  'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36 Lark/7.30.0 LarkLocale/zh_CN ChannelName/Feishu'

const linkedFeishu: LoginIdentities['identities'][number] = {
  id: 'identity-1',
  provider: 'feishu',
  issuer: 'feishu:cli_fixture',
  display_name: 'Ada Feishu',
  avatar_url: null,
  tenant_key: 'tk_org',
  linked_at: 1_765_000_000,
  last_login_at: null,
  managed: false,
}

const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 30))
  })
const buttons = () =>
  Array.from(document.querySelectorAll<HTMLButtonElement>('button'))
const button = (text: string) =>
  buttons().find((element) => element.textContent?.trim() === text)
const link = (text: string) =>
  Array.from(document.querySelectorAll<HTMLAnchorElement>('a')).find(
    (element) => element.textContent?.trim() === text,
  )
const click = async (element: HTMLElement) => {
  await act(async () => element.click())
  await settle()
}

beforeEach(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  vi.clearAllMocks()
  await setProductLanguage('en-US')
  identities = {
    password: true,
    feishu_available: true,
    identities: [linkedFeishu],
  }
  mocks.getOptions.mockResolvedValue(feishuOptions)
  mocks.getIdentities.mockImplementation(async () => identities)
  mocks.unlinkIdentity.mockResolvedValue({ outcome: 'unlinked' })
  mocks.startFeishuFlow.mockResolvedValue({ started: true })
  useAuthStore.setState({
    user: { id: 'u1', nickname: 'Ada', email: 'ada@example.com' } as never,
    isAuthenticated: true,
  })
  client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  client.clear()
  container.remove()
  vi.restoreAllMocks()
})

const render = async (state?: unknown) => {
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter
          initialEntries={[{ pathname: ROUTES.SETTINGS_LOGIN_METHODS, state }]}
        >
          <Routes>
            <Route
              path={ROUTES.SETTINGS_LOGIN_METHODS}
              element={<LoginMethodsPage />}
            />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  )
  await settle()
}

it('lists the linked account and the password, and unlinks after confirming', async () => {
  await render()
  expect(container.textContent).toContain('Feishu · linked')
  expect(container.textContent).toContain('Ada Feishu · linked')
  expect(container.textContent).toContain('Organization tk_org')
  expect(container.textContent).toContain('ada@example.com')
  expect(link('Change password')?.getAttribute('href')).toBe(
    ROUTES.SETTINGS_PROFILE,
  )

  await click(button('Unlink')!)
  expect(document.body.textContent).toContain('Unlink Feishu?')
  const dialogButtons = Array.from(
    document.querySelectorAll<HTMLButtonElement>(
      '[role="alertdialog"] button, [role="dialog"] button',
    ),
  )
  const confirm = dialogButtons.find(
    (element) => element.textContent?.trim() === 'Unlink',
  )
  identities = { ...identities, identities: [] }
  await click(confirm!)

  expect(mocks.unlinkIdentity).toHaveBeenCalledWith('identity-1')
  expect(mocks.forget).toHaveBeenCalled()
  expect(mocks.success).toHaveBeenCalledWith('Feishu unlinked.')
  // Back to the link row once the list refreshes.
  expect(button('Link Feishu')).toBeTruthy()
})

it('does not offer to remove the only way to sign in', async () => {
  identities = { ...identities, password: false }
  await render()
  const unlink = button('Unlink')!
  expect(unlink.disabled).toBe(true)
  expect(unlink.title).toBe('This is the only way to sign in')
  expect(container.textContent).toContain('Not set')
  expect(link('Change password')).toBeUndefined()
})

it('explains a refused unlink inside the dialog', async () => {
  mocks.unlinkIdentity.mockRejectedValue(
    new APIError(400, '103', 'refused', { outcome: 'last_sign_in_method' }),
  )
  await render()
  await click(button('Unlink')!)
  const confirm = Array.from(
    document.querySelectorAll<HTMLButtonElement>(
      '[role="alertdialog"] button, [role="dialog"] button',
    ),
  ).find((element) => element.textContent?.trim() === 'Unlink')
  await click(confirm!)
  expect(document.querySelector('[role="alert"]')?.textContent).toBe(
    'This is the account’s only sign-in method, so it can’t be removed.',
  )
  expect(mocks.forget).not.toHaveBeenCalled()
})

it('keeps a sign-in method the organisation manages and says why', async () => {
  identities = {
    ...identities,
    identities: [{ ...linkedFeishu, managed: true }],
  }
  await render()
  expect(container.textContent).toContain('Managed by your organization')
  expect(container.textContent).toContain(
    'kept by your organization’s enterprise connection, so it can’t be removed here',
  )
  expect(button('Unlink')).toBeUndefined()
})

it('explains an unlink the organisation refused meanwhile', async () => {
  mocks.unlinkIdentity.mockRejectedValue(
    new APIError(400, '103', 'refused', { outcome: 'managed_by_organisation' }),
  )
  await render()
  await click(button('Unlink')!)
  const confirm = Array.from(
    document.querySelectorAll<HTMLButtonElement>(
      '[role="alertdialog"] button, [role="dialog"] button',
    ),
  ).find((element) => element.textContent?.trim() === 'Unlink')
  await click(confirm!)
  expect(document.querySelector('[role="alert"]')?.textContent).toBe(
    'Your organization’s enterprise connection manages this sign-in method, so it can’t be unlinked.',
  )
  expect(mocks.forget).not.toHaveBeenCalled()
})

it('starts linking Feishu and stays busy while the browser leaves', async () => {
  identities = { ...identities, identities: [] }
  await render()
  await click(button('Link Feishu')!)
  expect(mocks.startFeishuFlow).toHaveBeenCalledWith(
    'link',
    ROUTES.SETTINGS_LOGIN_METHODS,
    expect.objectContaining({ inClient: false }),
  )
  expect(button('Link Feishu')?.disabled).toBe(true)
})

it('links through the Feishu client when opened inside it', async () => {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(FEISHU_UA)
  identities = { ...identities, identities: [] }
  await render()
  await click(button('Link Feishu')!)
  expect(mocks.startFeishuFlow).toHaveBeenCalledWith(
    'link',
    ROUTES.SETTINGS_LOGIN_METHODS,
    expect.objectContaining({ inClient: true }),
  )
  // The callback page is loaded afresh: Feishu checks the loaded address.
  expect(mocks.startFeishuFlow.mock.calls[0][2]).not.toHaveProperty('open')
})

it('says so when linking is unavailable and lets the user try again', async () => {
  identities = { ...identities, identities: [] }
  mocks.startFeishuFlow.mockResolvedValue({
    started: false,
    outcome: 'disabled',
  })
  await render()
  await click(button('Link Feishu')!)
  expect(button('Link Feishu')?.disabled).toBe(false)
  expect(mocks.error).toHaveBeenCalledWith(
    'Feishu sign-in isn’t available right now. Try again later or contact your administrator.',
  )
})

it('hides linking when Feishu sign-in is off and confirms a fresh link once', async () => {
  identities = { ...identities, feishu_available: false, identities: [] }
  await render({ feishuLinked: true })
  expect(button('Link Feishu')).toBeUndefined()
  expect(mocks.success).toHaveBeenCalledTimes(1)
  expect(mocks.success).toHaveBeenCalledWith(
    'Feishu is linked. You can sign in with it from now on.',
  )
})
