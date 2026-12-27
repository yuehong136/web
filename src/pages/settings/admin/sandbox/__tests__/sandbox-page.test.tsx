// @vitest-environment jsdom
import * as React from 'react'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { adminAPI, setAdminToken } from '@/api/admin'
import { changeLanguage } from '@/locales/i18n'
import { SandboxPage } from '../sandbox-page'
import { sandboxSubmitConfig } from '../config-values'
import type { SandboxConfig, SandboxSchema, SandboxTestResult } from '../types'

vi.mock('@/lib/toast', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
const config: SandboxConfig = {
  provider_type: 'ssh',
  config: { host: 'owned.invalid', username: 'runner', port: 22 },
  configured_secrets: ['password'],
  active_provider_type: 'ssh',
  effective_provider_type: 'ssh',
  environment_overrides: [],
}
const schema: SandboxSchema = {
  host: { type: 'string', required: true },
  username: { type: 'string', required: true },
  port: { type: 'integer', default: 22, min: 1, max: 65535 },
  password: { type: 'string', secret: true },
  private_key: { type: 'string', secret: true, multiline: true },
  passphrase: { type: 'string', secret: true },
  known_hosts: { type: 'string', default: '' },
}
let root: Root
let container: HTMLDivElement
let client: QueryClient
const tick = async () => {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20))
  })
}
const input = (name: string) =>
  container.querySelector<HTMLInputElement>(`#sandbox-${name}`)!
async function fill(name: string, value: string) {
  await act(async () => {
    const element = input(name)
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(element, value)
    element.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

beforeEach(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  await changeLanguage('en-US')
  setAdminToken('owned.admin.jwt')
  vi.spyOn(adminAPI, 'listSandboxProviders').mockResolvedValue([
    { id: 'ssh', name: 'SSH', description: '', available: true },
  ])
  vi.spyOn(adminAPI, 'getSandboxConfig').mockImplementation(async () =>
    structuredClone(config),
  )
  vi.spyOn(adminAPI, 'getSandboxSchema').mockResolvedValue(schema)
  vi.spyOn(adminAPI, 'saveSandboxConfig').mockImplementation(
    async (_provider, values) => ({
      ...config,
      config: {
        host: values.host!,
        username: values.username!,
        port: values.port!,
      },
    }),
  )
  client = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        refetchOnWindowFocus: false,
        refetchOnReconnect: true,
        staleTime: 0,
      },
    },
  })
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <SandboxPage />
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  )
  await tick()
  await tick()
})
afterEach(async () => {
  await act(async () => root.unmount())
  client.clear()
  container.remove()
  localStorage.clear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  Reflect.deleteProperty(navigator, 'clipboard')
})

it('keeps dirty credentials across a background refetch and clears them after explicit save', async () => {
  await fill('host', 'draft.invalid')
  await fill('password', 'owned-draft-secret')
  expect(input('password').value).toBe('owned-draft-secret')
  await act(async () => {
    await client.invalidateQueries({ queryKey: ['admin', 'sandbox', 'config'] })
  })
  await tick()
  expect(input('host').value).toBe('draft.invalid')
  expect(input('password').value).toBe('owned-draft-secret')
  await act(async () =>
    container
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })),
  )
  await tick()
  expect(adminAPI.saveSandboxConfig).toHaveBeenCalledWith(
    'ssh',
    expect.objectContaining({
      host: 'draft.invalid',
      password: 'owned-draft-secret',
      private_key: '',
      passphrase: '',
    }),
    true,
  )
  expect(input('password').value).toBe('')
  expect(input('host').value).toBe('draft.invalid')
})

it('omits readonly fields, keeps integer zero and clears only the unused SSH method', () => {
  const values = sandboxSubmitConfig(
    {
      max_artifacts: 0,
      local_enabled: true,
      deployment_only: true,
      password: '',
      private_key: 'owned-key',
    },
    {
      max_artifacts: { type: 'integer' },
      local_enabled: { type: 'boolean', readonly: true },
      deployment_only: { type: 'boolean', scope: 'deployment' },
      ...schema,
    },
    'ssh',
    'private_key',
    [],
  )
  expect(values.max_artifacts).toBe(0)
  expect(values.password).toBe('')
  expect(values.private_key).toBe('owned-key')
  expect(values).not.toHaveProperty('local_enabled')
  expect(values).not.toHaveProperty('deployment_only')
})

const result: SandboxTestResult = {
  success: true,
  message: 'Test PASSED | Output: token=owned-message-secret',
  details: {
    exit_code: 0,
    execution_time: 0.12,
    stdout: '2 + 2 = 4\nTEST_PASSED\n',
    stderr: '',
  },
}
const button = (text: string) =>
  Array.from(container.querySelectorAll('button')).find(
    (item) => item.textContent === text,
  )!
const terminal = () =>
  container.querySelector('section[aria-label="Python connection test"]')
const cacheState = () =>
  JSON.stringify(
    client
      .getMutationCache()
      .getAll()
      .map((item) => item.state),
  )
async function click(text: string) {
  await act(async () => button(text).click())
  await tick()
}
function pendingTest() {
  let release!: (response: SandboxTestResult) => void
  const request = vi.spyOn(adminAPI, 'testSandboxConnection').mockReturnValue(
    new Promise<SandboxTestResult>((resolve) => {
      release = resolve
    }),
  )
  return { release, request }
}

it('tests the current draft once without saving, then hides the receipt when the draft changes', async () => {
  const { release, request } = pendingTest()
  await fill('host', '')
  await click('Test connection')
  expect(request).not.toHaveBeenCalled()
  await fill('host', 'draft.invalid')
  const target = button('Test connection')
  target.focus()
  await act(async () => {
    target.click()
    target.click()
    container
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
  })
  await tick()
  expect(request).toHaveBeenCalledExactlyOnceWith(
    'ssh',
    expect.objectContaining({ host: 'draft.invalid' }),
  )
  expect(terminal()?.textContent).toContain('Testing…')
  expect(target.getAttribute('aria-busy')).toBe('true')
  expect(document.activeElement).toBe(target)
  await act(async () => release(result))
  await tick()
  expect(terminal()?.textContent).toContain('Connection test passed')
  expect(terminal()?.textContent).toContain('Exit code 0')
  expect(terminal()?.textContent).toContain('120 ms')
  expect(terminal()?.querySelector('pre')?.textContent).toBe(
    result.details.stdout,
  )
  expect(document.activeElement).toBe(target)
  expect(container.textContent).not.toContain('owned-message-secret')
  expect(cacheState()).not.toContain('owned-message-secret')
  await fill('host', 'another.invalid')
  expect(terminal()).toBeNull()
  expect(adminAPI.saveSandboxConfig).not.toHaveBeenCalled()
})

it('keeps failed stderr first, separate, scrollable and copies each complete stream as plain text', async () => {
  const stdout = '<b>output</b>\n'.repeat(750)
  const stderr = 'ModuleNotFoundError: missing example\n'
  const writeText = vi.fn().mockResolvedValue(undefined)
  vi.stubGlobal('isSecureContext', true)
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText },
  })
  vi.spyOn(adminAPI, 'testSandboxConnection').mockResolvedValue({
    ...result,
    success: false,
    details: { exit_code: 1, execution_time: 1.27, stdout, stderr },
  })
  await click('Test connection')
  const panel = terminal()!
  expect(panel.textContent).toContain('Connection test failed')
  expect(panel.textContent).toContain('Exit code 1')
  expect(panel.textContent).toContain('1.27 sec')
  const streams = Array.from(panel.querySelectorAll('pre'))
  expect(streams.map(({ textContent }) => textContent)).toEqual([
    stderr,
    stdout,
  ])
  expect(streams.every((stream) => stream.tabIndex === 0)).toBe(true)
  expect(panel.querySelector('b')).toBeNull()
  for (const copy of panel.querySelectorAll<HTMLButtonElement>(
    'button[aria-label^="Copy "]',
  )) {
    await act(async () => copy.click())
  }
  expect(writeText.mock.calls).toEqual([[stderr], [stdout]])
  const toggle = panel.querySelector<HTMLButtonElement>(
    'button[aria-expanded]',
  )!
  await act(async () => toggle.click())
  expect(toggle.getAttribute('aria-expanded')).toBe('false')
  expect(adminAPI.testSandboxConnection).toHaveBeenCalledTimes(1)
  expect(adminAPI.saveSandboxConfig).not.toHaveBeenCalled()
})

it('does not expose credentials through output, the API message, a request error or mutation data', async () => {
  await fill('password', 'owned-draft-secret')
  const request = vi
    .spyOn(adminAPI, 'testSandboxConnection')
    .mockResolvedValueOnce({
      ...result,
      details: {
        ...result.details,
        stdout: 'owned-draft-secret\nTEST_PASSED\n',
        stderr: 'Authorization: Bearer owned-error-secret',
      },
    })
    .mockRejectedValueOnce(new Error('token=owned-server-secret'))
  await click('Test connection')
  expect(terminal()?.textContent).toContain('sensitive information')
  expect(terminal()?.querySelector('pre, button')).toBeNull()
  expect(terminal()?.textContent).not.toContain('owned-')
  expect(cacheState()).not.toContain('owned-')
  await click('Test connection')
  expect(terminal()?.textContent).toContain('Could not verify execution')
  expect(terminal()?.textContent).not.toContain('owned-')
  expect(cacheState()).not.toContain('owned-')
  expect(request).toHaveBeenCalledTimes(2)
  await click('Clear saved credential')
  expect(terminal()).toBeNull()
})

it('does not reuse a receipt after changing authentication or activation', async () => {
  vi.spyOn(adminAPI, 'testSandboxConnection').mockResolvedValue(result)
  await click('Test connection')
  await act(async () => input('set-active').click())
  expect(terminal()).toBeNull()
  await click('Test connection')
  await click('Private key')
  expect(terminal()).toBeNull()
  expect(adminAPI.testSandboxConnection).toHaveBeenCalledTimes(2)
})

it('discards a late receipt if the saved configuration changed in the background', async () => {
  const { release } = pendingTest()
  await click('Test connection')
  expect(terminal()).not.toBeNull()
  await act(async () => {
    client.setQueryData(['admin', 'sandbox', 'config', undefined], {
      ...config,
      configured_secrets: [],
    })
  })
  await tick()
  await act(async () => release(result))
  await tick()
  expect(terminal()).toBeNull()
  expect(button('Test connection').disabled).toBe(false)
})

it('does not attribute a late response to a different provider', async () => {
  const { release, request } = pendingTest()
  await act(async () => {
    client.setQueryData(
      ['admin', 'sandbox', 'providers'],
      [
        { id: 'ssh', name: 'SSH', available: true },
        { id: 'e2b', name: 'E2B', available: true },
      ],
    )
  })
  await tick()
  await click('Test connection')
  vi.mocked(adminAPI.getSandboxConfig).mockResolvedValue({
    ...config,
    provider_type: 'e2b',
    config: {},
    configured_secrets: [],
  })
  vi.mocked(adminAPI.getSandboxSchema).mockResolvedValue({
    api_key: { type: 'string', secret: true },
  })
  await click('E2B')
  await tick()
  expect(input('api_key')).toBeTruthy()
  await act(async () => release(result))
  await tick()
  expect(terminal()).toBeNull()
  expect(request).toHaveBeenCalledTimes(1)
})

it('reports an incomplete gateway response and never renders an echoed configuration', async () => {
  vi.spyOn(adminAPI, 'testSandboxConnection').mockResolvedValue({
    connected: true,
    config: { token: 'owned-gateway-secret' },
  } as unknown as SandboxTestResult)
  await click('Test connection')
  expect(terminal()?.textContent).toContain('incomplete execution details')
  expect(container.textContent).not.toContain('Connection test passed')
  expect(container.textContent).not.toContain('owned-gateway-secret')
  expect(cacheState()).not.toContain('owned-gateway-secret')
  await act(async () => {
    client.setQueryData(['admin', 'sandbox', 'providers'], [])
    client.setQueryData(['admin', 'sandbox', 'config', undefined], {})
  })
  await tick()
  expect(container.textContent).toContain('No execution providers available')
  expect(container.querySelector('form')).toBeNull()
})

it.each([
  { provider_type: 'ssh', config: { password: 'owned-credential' } },
  { ...config, config: { ...config.config, password: 'owned-credential' } },
])(
  'rejects unprotected configuration responses before they enter the query cache',
  async (unsafe) => {
    vi.mocked(adminAPI.getSandboxConfig).mockResolvedValue(
      unsafe as SandboxConfig,
    )
    await act(async () => {
      await client.invalidateQueries({
        queryKey: ['admin', 'sandbox', 'config'],
      })
    })
    await tick()
    expect(container.textContent).toContain('No execution providers available')
    expect(container.querySelector('form')).toBeNull()
    expect(
      client.getQueryData(['admin', 'sandbox', 'config', undefined]),
    ).toBeNull()
    expect(
      JSON.stringify(
        client
          .getQueryCache()
          .getAll()
          .map((q) => q.state),
      ),
    ).not.toContain('owned-credential')
  },
)

it('clears the last receipt before saving and hides any untrusted save error', async () => {
  vi.spyOn(adminAPI, 'testSandboxConnection').mockResolvedValue(result)
  vi.mocked(adminAPI.saveSandboxConfig).mockRejectedValue(
    new Error('token=owned-credential'),
  )
  await click('Test connection')
  expect(terminal()).not.toBeNull()
  await click('Save configuration')
  expect(terminal()).toBeNull()
  expect(container.textContent).toContain('Could not save the configuration')
  expect(container.textContent).not.toContain('owned-credential')
  expect(
    client
      .getMutationCache()
      .getAll()
      .some(({ state }) => String(state.error).includes('owned-credential')),
  ).toBe(false)
})

it('binds a Tenki key to its endpoint, preserves explicit false and drops an old draft before retry', async () => {
  const account = {
    ...config,
    provider_type: 'tenki',
    config: {
      base_url: 'https://one.example',
      allow_outbound: false,
      timeout: 30,
    },
    configured_secrets: ['api_key'],
  }
  vi.mocked(adminAPI.getSandboxConfig).mockResolvedValue(account)
  vi.mocked(adminAPI.getSandboxSchema).mockResolvedValue({
    base_url: { type: 'string' },
    api_key: { type: 'string', required: true, secret: true },
    allow_outbound: { type: 'boolean' },
    timeout: { type: 'integer', min: 1, max: 600 },
  })
  await act(async () => {
    client.setQueryData(
      ['admin', 'sandbox', 'providers'],
      [
        { id: 'ssh', name: 'SSH', available: true },
        { id: 'tenki', name: 'Tenki', available: true },
      ],
    )
  })
  await tick()
  await click('Tenki')
  await tick()
  expect(input('api_key').required).toBe(false)
  expect(input('allow_outbound').getAttribute('aria-checked')).toBe('false')
  const probe = vi
    .spyOn(adminAPI, 'testSandboxConnection')
    .mockRejectedValueOnce(new Error('untrusted'))
    .mockResolvedValue(result)
  await fill('api_key', 'old-draft')
  await fill('base_url', 'https://two.example')
  expect(input('api_key').value).toBe('')
  expect(input('api_key').required).toBe(true)
  expect(button('Test connection').disabled).toBe(true)
  expect(button('Save configuration').disabled).toBe(true)
  await fill('api_key', 'replacement')
  await click('Test connection')
  await tick()
  expect(input('api_key').value).toBe('replacement')
  await click('Test connection')
  await tick()
  expect(probe).toHaveBeenCalledTimes(2)
  expect(probe).toHaveBeenLastCalledWith('tenki', {
    base_url: 'https://two.example',
    allow_outbound: false,
    timeout: 30,
    api_key: 'replacement',
  })
  expect(cacheState()).not.toContain('replacement')
  vi.mocked(adminAPI.saveSandboxConfig).mockResolvedValue({
    ...account,
    config: { ...account.config, base_url: 'https://two.example' },
  })
  await click('Save configuration')
  await tick()
  expect(adminAPI.saveSandboxConfig).toHaveBeenCalledWith(
    'tenki',
    expect.objectContaining({ api_key: 'replacement', allow_outbound: false }),
    false,
  )
  expect(input('api_key').value).toBe('')
})
