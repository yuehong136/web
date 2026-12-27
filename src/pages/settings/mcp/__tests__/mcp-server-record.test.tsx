// @vitest-environment jsdom
import { act, type ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { mcpAPI } from '@/api/mcp'
import { createReactHarness } from '@/components/ui/__tests__/helpers/react-harness'
import { useTestMCPConnection } from '@/hooks/use-mcp-request'
import i18n, { setProductLanguage } from '@/locales/i18n'
import type { MCPServer } from '@/types/mcp'
import { MCPServerDialogs } from '../mcp-server-dialogs'
import { MCPTestPanel } from '../mcp-test-panel'

vi.mock('@/lib/toast', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const view = createReactHarness()
let client: QueryClient
const close = vi.fn()
const saved = vi.fn()

/** As the list gives it: the API leaves the request headers out. */
const listed: MCPServer = {
  id: 'server',
  name: 'Tickets',
  server_type: 'sse',
  url: 'https://example.com/mcp',
  variables: { region: 'eu' },
}
const record: MCPServer = { ...listed, headers: { Authorization: 'fixture' } }

const render = (children: ReactNode) =>
  view.render(
    <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  )
const editing = (
  <MCPServerDialogs
    state={{ mode: 'edit', server: listed }}
    returnFocus={null}
    onClose={close}
    onSaved={saved}
    onDeleted={() => {}}
  />
)
const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
const button = (text: string) =>
  [...document.querySelectorAll('button')].find(
    (element) => element.textContent === text,
  )
const submit = () =>
  act(async () => {
    document
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
  })

beforeEach(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  vi.clearAllMocks()
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  await setProductLanguage('en-US')
})
afterEach(async () => {
  await view.cleanup()
  client.clear()
  vi.restoreAllMocks()
})

it('keeps the stored request headers when an edit is saved', async () => {
  vi.spyOn(mcpAPI, 'getServerDetail').mockResolvedValue(record)
  const update = vi.spyOn(mcpAPI, 'updateServer').mockResolvedValue(record)
  await render(editing)
  await settle()
  await submit()
  expect(update).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({
      mcp_id: 'server',
      headers: { Authorization: 'fixture' },
    }),
  )
  expect(saved).toHaveBeenCalledOnce()
})

it('shows no form to save while the stored server cannot be read', async () => {
  const read = vi
    .spyOn(mcpAPI, 'getServerDetail')
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValue(record)
  await render(editing)
  expect(document.querySelector('form')).toBeNull()
  await settle()
  expect(document.querySelector('form')).toBeNull()
  await act(async () => button(i18n.t('common.retry'))!.click())
  await settle()
  expect(read).toHaveBeenCalledTimes(2)
  expect(document.querySelector('form')).toBeTruthy()
})

it('reads the server again for each edit, and never under one', async () => {
  const read = vi.spyOn(mcpAPI, 'getServerDetail').mockResolvedValue(record)
  await render(editing)
  await settle()
  await act(async () => void client.refetchQueries({ type: 'active' }))
  expect(document.querySelector('form')).toBeTruthy()
  await render(null)
  await settle()
  const before = read.mock.calls.length
  await render(editing)
  await settle()
  expect(read.mock.calls.length).toBe(before + 1)
})

it('tests a stored server with its own request headers', async () => {
  vi.spyOn(mcpAPI, 'getServerDetail').mockResolvedValue(record)
  const test = vi.spyOn(mcpAPI, 'testConnection').mockResolvedValue([])
  await render(<MCPTestPanel server={listed} />)
  await settle()
  await act(async () => document.querySelector('form')!.requestSubmit())
  expect(test).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({
      headers: { Authorization: 'fixture' },
      variables: { region: 'eu' },
    }),
  )
})

it('tests a stored server from the list with its own request headers', async () => {
  vi.spyOn(mcpAPI, 'getServerDetail').mockResolvedValue(record)
  const test = vi.spyOn(mcpAPI, 'testConnection').mockResolvedValue([])
  function QuickTest() {
    const { mutate } = useTestMCPConnection()
    return <button onClick={() => mutate('server')}>Quick test</button>
  }
  await render(<QuickTest />)
  await act(async () => button('Quick test')!.click())
  await settle()
  expect(test.mock.calls[0][0]).toMatchObject({
    url: listed.url,
    headers: { Authorization: 'fixture' },
  })
})
