// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type {
  AdminFeishuLogin,
  EnterpriseConnection,
  RegistrationRequest,
} from '@/api/admin'
import { setProductLanguage } from '@/locales/i18n'
import { LoginSignupPage } from '..'

const mocks = vi.hoisted(() => ({
  token: 'admin-token' as string | null,
  verify: vi.fn(),
  getFeishuLogin: vi.fn(),
  updateFeishuLogin: vi.fn(),
  listRegistrationRequests: vi.fn(),
  approveRegistrationRequest: vi.fn(),
  rejectRegistrationRequest: vi.fn(),
  listEnterpriseConnections: vi.fn(),
  setEnterpriseWebLogin: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
}))
vi.mock('@/api/admin', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/admin')>()),
  getAdminToken: () => mocks.token,
  setAdminToken: (token: string | null) => {
    mocks.token = token
  },
  adminAPI: {
    verify: mocks.verify,
    getFeishuLogin: mocks.getFeishuLogin,
    updateFeishuLogin: mocks.updateFeishuLogin,
    listRegistrationRequests: mocks.listRegistrationRequests,
    approveRegistrationRequest: mocks.approveRegistrationRequest,
    rejectRegistrationRequest: mocks.rejectRegistrationRequest,
    listEnterpriseConnections: mocks.listEnterpriseConnections,
    setEnterpriseWebLogin: mocks.setEnterpriseWebLogin,
  },
}))
vi.mock('@/lib/toast', () => ({
  toast: { success: mocks.success, error: mocks.error },
}))

let root: Root
let container: HTMLDivElement
let client: QueryClient
let settings: AdminFeishuLogin
let connections: EnterpriseConnection[]

const loginAppConnection: EnterpriseConnection = {
  id: 'conn-1',
  organisation: 'Org A',
  channels: ['Ops bot'],
  health: 'healthy',
  provisioning_mode: 'jit',
  web_login_enabled: false,
  unusable: null,
}
const otherAppConnection: EnterpriseConnection = {
  id: 'conn-2',
  organisation: 'Org B',
  channels: [],
  health: 'healthy',
  provisioning_mode: 'link_only',
  web_login_enabled: false,
  unusable: 'other_app',
}
const enterpriseSwitch = (org: string) =>
  container.querySelector<HTMLButtonElement>(
    `[aria-label="Use the enterprise connection for web sign-in of ${org}"]`,
  )

const request: RegistrationRequest = {
  id: 'req-1',
  provider: 'feishu',
  issuer: 'feishu:cli_fixture',
  subject: 'ou_fixture',
  tenant_key: 'tk_org',
  display_name: 'Ada Feishu',
  avatar_url: null,
  state: 'pending',
  requested_at: '2026-12-07T08:00:00Z',
  decided_at: null,
  decided_by: null,
  user_id: null,
}

const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 30))
  })
const button = (text: string) =>
  Array.from(document.querySelectorAll<HTMLButtonElement>('button')).find(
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
  mocks.token = 'admin-token'
  settings = {
    enabled: true,
    app_id: 'cli_fixture',
    app_secret_set: true,
    app_secret_unreadable: false,
    domain: 'feishu',
    redirect_uri: 'https://cairvo.example/auth/feishu/callback',
    registration: 'approval',
    allowed_tenant_keys: [],
    token_endpoint_version: 'v2',
    locked: [],
    ready: true,
    secret_storage_available: true,
  }
  mocks.verify.mockResolvedValue({})
  mocks.getFeishuLogin.mockImplementation(async () => settings)
  mocks.updateFeishuLogin.mockImplementation(async (update) => {
    settings = { ...settings, ...update }
    return settings
  })
  mocks.listRegistrationRequests.mockResolvedValue({
    total: 1,
    items: [request],
  })
  mocks.approveRegistrationRequest.mockResolvedValue({
    ...request,
    state: 'approved',
  })
  connections = [loginAppConnection, otherAppConnection]
  mocks.listEnterpriseConnections.mockImplementation(async () => connections)
  mocks.setEnterpriseWebLogin.mockImplementation(
    async (id: string, enabled: boolean) => {
      connections = connections.map((connection) =>
        connection.id === id
          ? { ...connection, web_login_enabled: enabled }
          : connection,
      )
      return connections.find((connection) => connection.id === id)
    },
  )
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
})

const render = async () => {
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <LoginSignupPage />
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  )
  // The queue mounts once the settings load, then loads itself.
  await settle()
  await settle()
}

it('asks for the administrator sign-in first', async () => {
  mocks.token = null
  await render()
  expect(mocks.getFeishuLogin).not.toHaveBeenCalled()
  expect(container.querySelector('input[type="password"]')).toBeTruthy()
})

it('saves only what changed', async () => {
  await render()
  expect(container.textContent).toContain('Working')
  expect(button('Save changes')?.disabled).toBe(true)

  const open = container.querySelector<HTMLElement>(
    '[role="radio"][value="open"]',
  )!
  expect(
    document.getElementById(open.getAttribute('aria-labelledby')!)?.textContent,
  ).toBe('Open')
  await click(open)
  expect(button('Save changes')?.disabled).toBe(false)
  await click(button('Save changes')!)

  expect(mocks.updateFeishuLogin).toHaveBeenCalledWith({ registration: 'open' })
  expect(mocks.success).toHaveBeenCalledWith('Sign-in settings saved.')
  // The saved answer becomes the new baseline.
  expect(button('Save changes')?.disabled).toBe(true)
})

it('explains what the admin service would refuse before saving', async () => {
  await render()
  await click(button('Remove')!)
  expect(container.textContent).toContain('Removed when you save')
  expect(container.querySelector('[role="alert"]')?.textContent).toBe(
    'To turn sign-in on, fill in the App ID, the App Secret and the redirect URI.',
  )
  expect(button('Save changes')?.disabled).toBe(true)

  await click(button('Undo')!)
  expect(container.querySelector('[role="alert"]')).toBeNull()
})

it('shows deployment-owned fields read-only', async () => {
  settings = { ...settings, locked: ['enabled', 'app_secret'] }
  await render()
  expect(
    container.querySelector<HTMLButtonElement>('[role="switch"]')?.disabled,
  ).toBe(true)
  expect(button('Remove')).toBeUndefined()
  expect(container.textContent).toContain('Deployment config')
})

it('approves a request and explains a refused review', async () => {
  await render()
  expect(container.textContent).toContain('Ada Feishu')
  expect(container.textContent).toContain('Organization tk_org')

  await click(button('Approve')!)
  expect(mocks.approveRegistrationRequest).toHaveBeenCalledWith('req-1')
  expect(mocks.success).toHaveBeenCalledWith(
    'Approved Ada Feishu. Their account is ready.',
  )

  mocks.rejectRegistrationRequest.mockRejectedValue(
    new Error('already_decided'),
  )
  await click(button('Reject')!)
  expect(mocks.error).toHaveBeenCalledWith(
    'The request from Ada Feishu was already handled.',
  )
})

it('hands an organisation’s web sign-in to its enterprise connection of the sign-in app', async () => {
  await render()
  expect(container.textContent).toContain('Enterprise connections')
  expect(container.textContent).toContain(
    'Creates members automatically · Channels: Ops bot',
  )
  // Another app's connection says why it cannot, and cannot be turned on.
  expect(container.textContent).toContain(
    'This enterprise connection uses a different Feishu app. Only a connection of the sign-in app itself can handle web sign-in.',
  )
  expect(enterpriseSwitch('Org B')?.disabled).toBe(true)

  await click(enterpriseSwitch('Org A')!)
  expect(mocks.setEnterpriseWebLogin).toHaveBeenCalledWith('conn-1', true)
  expect(mocks.success).toHaveBeenCalledWith(
    'Web sign-in for Org A now goes through its enterprise connection.',
  )
  expect(enterpriseSwitch('Org A')?.getAttribute('aria-checked')).toBe('true')
})

it('explains a refused enterprise connection change and shows what the service holds', async () => {
  mocks.setEnterpriseWebLogin.mockRejectedValue(new Error('other_app'))
  await render()
  await click(enterpriseSwitch('Org A')!)
  expect(mocks.error).toHaveBeenCalledWith(
    'The enterprise connection of Org A isn’t the sign-in app, so it can’t handle web sign-in.',
  )
  expect(mocks.listEnterpriseConnections).toHaveBeenCalledTimes(2)
})

it('warns that an unhealthy connection in use refuses sign-in, and still lets it be turned off', async () => {
  connections = [
    {
      ...loginAppConnection,
      health: 'degraded',
      web_login_enabled: true,
      unusable: 'other_app',
    },
  ]
  await render()
  expect(container.textContent).toContain('Degraded')
  expect(enterpriseSwitch('Org A')?.disabled).toBe(false)
  await click(enterpriseSwitch('Org A')!)
  expect(mocks.setEnterpriseWebLogin).toHaveBeenCalledWith('conn-1', false)
  expect(mocks.success).toHaveBeenCalledWith(
    'Web sign-in for Org A is back on basic sign-in.',
  )
})
