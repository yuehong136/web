// @vitest-environment jsdom
import { act, type PropsWithChildren } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { mcpAPI } from '@/api/mcp'
import { createReactHarness } from '@/components/ui/__tests__/helpers/react-harness'
import { createQueryClient } from '@/lib/query-client'
import { setProductLanguage } from '@/locales/i18n'
import type { MCPServer } from '@/types/mcp'
import { MCPPage } from '../mcp-page'

// The page with its own hooks: an edit has to start from the server as it is,
// also while its test is open beside the list.

vi.mock('@/lib/toast', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('react-resizable-panels', () => ({
  Group: ({ children }: PropsWithChildren) => <div>{children}</div>,
  Panel: ({ children }: PropsWithChildren) => <div>{children}</div>,
  Separator: () => <hr />,
}))

const view = createReactHarness()
let stored: MCPServer
const read = vi.spyOn(mcpAPI, 'getServerDetail')
const update = vi.spyOn(mcpAPI, 'updateServer')

const settle = (isThere: () => unknown = () => true) =>
  vi.waitFor(async () => {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20))
    })
    if (!isThere()) throw new Error('Not there yet')
  })
const field = (label: string) => {
  const { htmlFor } = [...dialog()!.querySelectorAll('label')].find(
    ({ textContent }) => textContent?.startsWith(label),
  )!
  return document.getElementById(htmlFor) as HTMLInputElement
}
const type = (input: HTMLInputElement, value: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(
      Object.getPrototypeOf(input),
      'value',
    )!.set!.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]')
const testedUrl = () =>
  document.querySelector<HTMLInputElement>('#mcp-test-url')?.value
const edit = async () => {
  await act(async () => {
    const trigger = document.querySelector<HTMLElement>(
      'button[aria-label="Actions for Tickets"]',
    )!
    trigger.focus()
    trigger.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }),
    )
  })
  await act(async () =>
    [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')]
      .find(({ textContent }) => textContent === 'Edit config')!
      .click(),
  )
  await settle(() => dialog()?.querySelector('form'))
}
const save = async () => {
  await act(async () => dialog()!.querySelector('form')!.requestSubmit())
  await settle(() => !dialog())
}

beforeEach(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  await setProductLanguage('en-US')
  vi.stubGlobal('matchMedia', () =>
    Object.assign(new EventTarget(), { matches: false }),
  )
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
    new DOMRect(0, 0, 1400, 900),
  )
  stored = {
    id: 'server',
    name: 'Tickets',
    server_type: 'sse',
    url: 'https://old.example/mcp',
    headers: { Authorization: 'old' },
  }
  // As the API gives it: the list leaves the request headers out.
  vi.spyOn(mcpAPI, 'listServers').mockImplementation(async () => {
    const { headers: _left, ...server } = stored
    return { mcp_servers: [server], total: 1 }
  })
  read.mockReset().mockImplementation(async () => ({ ...stored }))
  update.mockReset().mockImplementation(async (request) => {
    stored = { ...stored, ...request }
    return stored
  })
})
afterEach(async () => {
  await view.cleanup()
  vi.unstubAllGlobals()
})

it('starts every edit and test from the server as it was last saved', async () => {
  await view.render(
    <QueryClientProvider client={createQueryClient()}>
      <MemoryRouter initialEntries={['/settings/mcp?tab=test&server=server']}>
        <MCPPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  await settle(testedUrl)
  expect(testedUrl()).toBe('https://old.example/mcp')

  await edit()
  await type(field('Server URL'), 'https://new.example/mcp')
  await save()
  expect(update).toHaveBeenLastCalledWith(
    expect.objectContaining({ headers: {}, variables: {} }),
  )
  // The test beside the list goes on with what was saved.
  await settle(testedUrl)
  expect(testedUrl()).toBe('https://new.example/mcp')

  stored = { ...stored, headers: { Authorization: 'new' } }
  await edit()
  await type(field('Description'), 'For support')
  await save()
  expect(update).toHaveBeenLastCalledWith(
    expect.objectContaining({
      url: 'https://new.example/mcp',
      headers: { Authorization: 'new' },
      description: 'For support',
    }),
  )
})

it('blocks dismissing a pending edit and keeps a failed change for one retry', async () => {
  await view.render(
    <QueryClientProvider client={createQueryClient()}>
      <MemoryRouter initialEntries={['/settings/mcp']}>
        <MCPPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  await settle(() =>
    document.querySelector('button[aria-label="Actions for Tickets"]'),
  )
  await edit()
  await type(field('Description'), 'Draft for support')
  let reject!: (cause: Error) => void
  update.mockImplementationOnce(
    () =>
      new Promise<MCPServer>((_, fail) => {
        reject = fail
      }),
  )
  const form = dialog()!.querySelector('form')!
  await act(async () => {
    form.requestSubmit()
    form.requestSubmit()
  })
  expect(update).toHaveBeenCalledTimes(1)
  const close = dialog()!.querySelector<HTMLButtonElement>(
    'button[aria-label="Close"]',
  )!
  expect(close.disabled).toBe(true)
  await act(async () => {
    close.click()
    form.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    )
  })
  expect(dialog()?.querySelector('form')).toBe(form)
  await act(async () => reject(new Error('Connection failed')))
  expect(close.disabled).toBe(false)
  expect(field('Description').value).toBe('Draft for support')
  expect(stored.description).toBeUndefined()
  await save()
  expect(update).toHaveBeenCalledTimes(2)
  expect(stored.description).toBe('Draft for support')
})
