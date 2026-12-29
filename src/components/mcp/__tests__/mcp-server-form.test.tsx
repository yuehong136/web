// @vitest-environment jsdom
import * as React from 'react'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { beforeEach, afterEach, expect, it, vi } from 'vitest'
import { MCPServerForm } from '@/components/mcp/MCPServerForm'
import i18n, { setProductLanguage } from '@/locales/i18n'
import { APIError } from '@/api/client-types'
import { MCP_SERVER_TYPES, type MCPServer } from '@/types/mcp'
import { toast } from '@/lib/toast'

const api = vi.hoisted(() => ({
  createServer: vi.fn(),
  updateServer: vi.fn(),
  testConnection: vi.fn(),
}))
vi.mock('@/api/mcp', () => ({ mcpAPI: api }))
vi.mock('@/lib/toast', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
let root: Root
let container: HTMLDivElement
const onSuccess = vi.fn()
const onCancel = vi.fn()
const existing = {
  id: 'server',
  name: 'Example server',
  url: 'https://example.com/mcp',
  server_type: 'streamable-http',
  headers: { Authorization: 'fixture' },
  variables: { options: { count: 2 } },
} as MCPServer
beforeEach(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  vi.clearAllMocks()
  api.createServer.mockResolvedValue(undefined)
  api.updateServer.mockResolvedValue(undefined)
  api.testConnection.mockResolvedValue([])
  await setProductLanguage('en-US')
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  await act(async () =>
    root.render(
      <MCPServerForm
        server={existing}
        onSuccess={onSuccess}
        onCancel={onCancel}
      />,
    ),
  )
})
afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
})
const tab = (name: string) =>
  Array.from(
    container.querySelectorAll<HTMLButtonElement>('[role="tab"]'),
  ).find((element) => element.textContent?.startsWith(name))!
const click = (element: HTMLElement) => act(async () => element.click())
const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })

it('uses native arrow-key tabs and preserves draft headers and JSON variables across panel changes', async () => {
  await act(async () => tab('Basic').focus())
  await act(async () =>
    tab('Basic').dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }),
    ),
  )
  await settle()
  expect(tab('Headers').getAttribute('aria-selected')).toBe('true')
  const value = container.querySelector<HTMLTextAreaElement>('textarea')!
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      'value',
    )!.set!.call(value, 'fixture-updated')
    value.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await click(tab('Variables'))
  expect(container.querySelector<HTMLTextAreaElement>('textarea')?.value).toBe(
    '{"count":2}',
  )
  await click(tab('Basic'))
  await click(tab('Headers'))
  expect(container.querySelector<HTMLTextAreaElement>('textarea')?.value).toBe(
    'fixture-updated',
  )
  await act(async () =>
    container
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })),
  )
  expect(api.updateServer).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({
      mcp_id: 'server',
      headers: { Authorization: 'fixture-updated' },
      variables: { options: { count: 2 } },
    }),
  )
  expect(onSuccess).toHaveBeenCalledOnce()
  expect(api.createServer).not.toHaveBeenCalled()
})

it('localizes the complete configuration flow and exposes a named close action', async () => {
  await act(async () => setProductLanguage('zh-CN'))
  expect(container.textContent).toContain('编辑 MCP 服务器')
  expect(tab('基本配置')).toBeTruthy()
  expect(container.querySelector('label[for]')?.textContent).toContain(
    '服务器名称',
  )
  const close = container.querySelector<HTMLElement>(
    'button[aria-label="关闭"]',
  )!
  await click(close)
  expect(onCancel).toHaveBeenCalledOnce()
  expect(api.updateServer).not.toHaveBeenCalled()
})

it('offers the two protocols supported by the production API', () => {
  expect(MCP_SERVER_TYPES).toEqual(['sse', 'streamable-http'])
  expect(
    Array.from(container.querySelectorAll('button[aria-pressed]')).map(
      (element) => element.textContent,
    ),
  ).toEqual([
    'Streamable HTTPStreamable HTTP transport',
    'SSEServer-sent events',
  ])
})

it.each(['en-US', 'zh-CN'] as const)(
  'sends seconds for a preview test and keeps a safe failure with the draft in %s',
  async (language) => {
    await act(async () => setProductLanguage(language))
    api.testConnection.mockRejectedValueOnce(new Error('private-credential'))
    await click(tab(i18n.t('mcp.form.test')))
    await click(
      Array.from(container.querySelectorAll<HTMLButtonElement>('button')).find(
        (element) => element.textContent === i18n.t('mcp.form.startTest'),
      )!,
    )
    expect(api.testConnection).toHaveBeenCalledExactlyOnceWith({
      url: existing.url,
      server_type: 'streamable-http',
      headers: existing.headers,
      variables: existing.variables,
      timeout: 10,
    })
    expect(container.textContent).toContain(i18n.t('mcp.form.testFailed'))
    expect(container.textContent).not.toContain('private-credential')
    expect(toast.error).toHaveBeenCalledExactlyOnceWith(
      i18n.t('mcp.form.testFailed'),
    )
    expect(onSuccess).not.toHaveBeenCalled()
    await click(tab(i18n.t('mcp.form.basic')))
    expect(container.querySelector<HTMLInputElement>('input')?.value).toBe(
      existing.name,
    )
    await click(tab(i18n.t('mcp.form.headers')))
    expect(
      container.querySelector<HTMLTextAreaElement>('textarea')?.value,
    ).toBe('fixture')
  },
)

it.each(['en-US', 'zh-CN'] as const)(
  'keeps the edit open and reports a localized save failure in %s',
  async (language) => {
    await act(async () => setProductLanguage(language))
    api.updateServer.mockRejectedValueOnce(new Error('private-sql-secret'))
    await act(async () =>
      container
        .querySelector('form')!
        .dispatchEvent(
          new Event('submit', { bubbles: true, cancelable: true }),
        ),
    )
    expect(onSuccess).not.toHaveBeenCalled()
    expect(toast.error).toHaveBeenCalledExactlyOnceWith(
      i18n.t('mcp.form.updateFailed'),
    )
    expect(container.textContent).not.toContain('private-sql-secret')
    expect(container.querySelector<HTMLInputElement>('input')?.value).toBe(
      existing.name,
    )
  },
)

it('keeps the new server draft when creation fails without displaying the response', async () => {
  await act(async () =>
    root.render(<MCPServerForm onSuccess={onSuccess} onCancel={onCancel} />),
  )
  api.createServer.mockRejectedValueOnce(new Error('private-provider-response'))
  await act(async () => {
    const setValue = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!
    for (const [input, value] of [
      [container.querySelector<HTMLInputElement>('input')!, 'New server'],
      [
        container.querySelector<HTMLInputElement>(
          'input[placeholder="http://localhost:3000/mcp"]',
        )!,
        existing.url,
      ],
    ] as const) {
      setValue.call(input, value)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    }
  })
  await act(async () =>
    container
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })),
  )
  expect(api.createServer).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ name: 'New server', url: existing.url }),
  )
  expect(toast.error).toHaveBeenCalledExactlyOnceWith(
    i18n.t('mcp.form.createFailed'),
  )
  expect(onSuccess).not.toHaveBeenCalled()
  expect(container.textContent).not.toContain('private-provider-response')
  expect(container.querySelector<HTMLInputElement>('input')?.value).toBe(
    'New server',
  )
})

it.each(['en-US', 'zh-CN'] as const)(
  'renders only known MCP failure codes in %s',
  async (language) => {
    await act(async () => {
      await setProductLanguage(language)
    })
    expect(i18n.language).toBe(language)
    api.testConnection.mockRejectedValueOnce(
      new APIError(200, 'MCP_FAKE_IP', 'private token'),
    )
    await click(tab(i18n.t('mcp.form.test')))
    const start = Array.from(
      container.querySelectorAll<HTMLButtonElement>('button'),
    ).find((el) => el.textContent === i18n.t('mcp.form.startTest'))!
    await click(start)
    expect(container.textContent).toContain(i18n.t('mcp.errors.fakeIp'))
    expect(container.textContent).toContain('Fake-IP')
    expect(container.textContent).not.toContain('private token')
    api.testConnection.mockRejectedValueOnce(
      new APIError(200, 'MCP_UNKNOWN', 'untrusted message'),
    )
    await click(start)
    expect(container.textContent).toContain(i18n.t('mcp.form.testFailed'))
    expect(container.textContent).not.toContain('untrusted message')
  },
)

it.each(['en-US', 'zh-CN'] as const)(
  'keeps edits and localizes a duplicate name in %s',
  async (language) => {
    await act(async () => setProductLanguage(language))
    api.updateServer.mockRejectedValueOnce(
      new APIError(200, 'MCP_DUPLICATE_NAME', 'private-details'),
    )
    const name = container.querySelector<HTMLInputElement>('input')!
    await act(async () => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value',
      )!.set!.call(name, 'Taken')
      name.dispatchEvent(new Event('input', { bubbles: true }))
    })
    const save = async () =>
      act(async () => {
        container
          .querySelector('form')!
          .dispatchEvent(
            new Event('submit', { bubbles: true, cancelable: true }),
          )
      })
    await save()
    expect(onSuccess).not.toHaveBeenCalled()
    expect(toast.error).toHaveBeenCalledExactlyOnceWith(
      i18n.t('mcp.errors.duplicateName'),
    )
    expect(name.value).toBe('Taken')
    expect(container.textContent).not.toContain('private-details')
  },
)

const inputValue = async (
  input: HTMLInputElement | HTMLTextAreaElement,
  value: string,
) => {
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      Object.getPrototypeOf(input),
      'value',
    )!.set!.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}
const submit = () =>
  act(async () => container.querySelector('form')!.requestSubmit())
const withToken = async (token: string) => {
  const server = {
    ...existing,
    headers: {
      Authorization: 'Token ${authorization_token}',
      'X-Region': 'West',
    },
    variables: {
      authorization_token: token,
      count: '123',
      options: { limit: 3 },
    },
  }
  await act(async () =>
    root.render(
      <MCPServerForm
        server={server}
        onSuccess={onSuccess}
        onCancel={onCancel}
      />,
    ),
  )
  await click(tab('Variables'))
  return server
}

it.each(['true', '123', 'null', '********'])(
  'keeps a saved token as opaque text when editing another value (%s)',
  async (token) => {
    const server = await withToken(token)
    const password = container.querySelector<HTMLInputElement>(
      'input[type="password"]',
    )
    expect(password?.value).toBe('')
    expect(password?.placeholder).not.toContain(token)
    expect(
      [...container.querySelectorAll('textarea')].map((v) => v.value),
    ).toEqual(['123', '{"limit":3}'])
    await inputValue(container.querySelectorAll('textarea')[1], '{"limit":5}')
    await click(tab('Connection test'))
    await click(
      [...container.querySelectorAll('button')].find(
        (b) => b.textContent === i18n.t('mcp.form.startTest'),
      )!,
    )
    const payload = {
      headers: server.headers,
      variables: { ...server.variables, options: { limit: 5 } },
    }
    expect(api.testConnection).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining(payload),
    )
    await submit()
    expect(api.updateServer).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining(payload),
    )
  },
)

it('replaces a token literally, restores the saved value on blank, or removes its dependent header', async () => {
  const server = await withToken('saved-value')
  const password = container.querySelector<HTMLInputElement>(
    'input[type="password"]',
  )!
  expect(container.innerHTML).not.toContain('saved-value')
  for (const [draft, saved] of [
    ['123', '123'],
    ['********', '********'],
    ['', 'saved-value'],
  ]) {
    await inputValue(password, draft)
    await submit()
    expect(api.updateServer).toHaveBeenLastCalledWith(
      expect.objectContaining({
        headers: server.headers,
        variables: { ...server.variables, authorization_token: saved },
      }),
    )
  }
  await click(
    container.querySelector<HTMLButtonElement>(
      'button[aria-label="Remove row 1"]',
    )!,
  )
  await submit()
  expect(api.updateServer).toHaveBeenLastCalledWith(
    expect.objectContaining({
      headers: { 'X-Region': 'West' },
      variables: { count: '123', options: { limit: 3 } },
    }),
  )
})

it('keeps connection drafts local to their origin, restores the original and forgets it on server switch', async () => {
  const server = await withToken('saved-value')
  await click(tab('Basic'))
  const url = () =>
    container.querySelector<HTMLInputElement>(
      'input[placeholder="http://localhost:3000/mcp"]',
    )!
  for (const address of [
    'http://example.com/mcp',
    'https://different.example/mcp',
    'https://example.com:8443/mcp',
    'invalid URL',
  ]) {
    await inputValue(url(), address)
    await click(tab('Variables'))
    expect(container.querySelectorAll('input,textarea')).toHaveLength(0)
    await click(tab('Connection test'))
    api.testConnection.mockClear()
    await click(
      [...container.querySelectorAll('button')].find(
        (button) => button.textContent === i18n.t('mcp.form.startTest'),
      )!,
    )
    if (address === 'invalid URL')
      expect(api.testConnection).not.toHaveBeenCalled()
    else
      expect(api.testConnection).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ url: address, headers: {}, variables: {} }),
      )
    await click(tab('Basic'))
    api.updateServer.mockClear()
    await submit()
    if (address === 'invalid URL') {
      expect(api.updateServer).not.toHaveBeenCalled()
      expect(toast.error).toHaveBeenCalledWith(i18n.t('mcp.errors.invalidUrl'))
      continue
    }
    expect(api.updateServer).toHaveBeenLastCalledWith(
      expect.objectContaining({ url: address, headers: {}, variables: {} }),
    )
  }
  await inputValue(url(), 'https://example.com/other-path')
  await submit()
  expect(api.updateServer).toHaveBeenLastCalledWith(
    expect.objectContaining({
      headers: server.headers,
      variables: server.variables,
    }),
  )
  await act(async () =>
    root.render(
      <MCPServerForm
        server={{ ...existing, id: 'different' }}
        onSuccess={onSuccess}
        onCancel={onCancel}
      />,
    ),
  )
  await submit()
  expect(api.updateServer).toHaveBeenLastCalledWith(
    expect.objectContaining({
      mcp_id: 'different',
      headers: existing.headers,
      variables: existing.variables,
    }),
  )
})

it('discards a delayed save after the form switches to another record', async () => {
  let finish!: () => void
  api.updateServer.mockImplementationOnce(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve
      }),
  )
  const form = container.querySelector('form')!
  await act(async () => {
    form.requestSubmit()
    form.requestSubmit()
  })
  expect(api.updateServer).toHaveBeenCalledTimes(1)
  expect(form.getAttribute('aria-busy')).toBe('true')
  await act(async () =>
    root.render(
      <MCPServerForm
        server={{ ...existing, id: 'different', name: 'Other' }}
        onSuccess={onSuccess}
        onCancel={onCancel}
      />,
    ),
  )
  await act(async () => finish())
  expect(onSuccess).not.toHaveBeenCalled()
  expect(toast.success).not.toHaveBeenCalled()
  expect(container.querySelector('input')?.value).toBe('Other')
  await act(async () => form.requestSubmit())
  expect(api.updateServer).toHaveBeenLastCalledWith(
    expect.objectContaining({ mcp_id: 'different' }),
  )
  expect(onSuccess).toHaveBeenCalledOnce()
})
