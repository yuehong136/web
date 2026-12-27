import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  ModelDiscoveryDialog,
  supportsModelDiscovery,
} from '../model-discovery-dialog'
import { useAuthStore } from '@/stores/auth'
import { apiClient } from '@/api/client'
import { stubNativeDialog } from '@/components/ui/__tests__/native-dialog'
import { changeLanguage } from '@/locales/i18n'

let root: Root, container: HTMLDivElement, client: QueryClient
let native: ReturnType<typeof stubNativeDialog>
const close = vi.fn()
const button = (label: string) =>
  [...document.querySelectorAll<HTMLButtonElement>('button')].find(
    (item) => item.textContent === label,
  )!
const click = async (element: HTMLElement) => {
  await act(async () => element.click())
}
const change = async (id: string, value: string) => {
  await act(async () => {
    const input = document.getElementById(id)!
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}
beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }))
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  vi.resetAllMocks()
  native = stubNativeDialog()
  useAuthStore.setState({ user: { id: 'discovery-owner' } as never })
  apiClient.setAuthToken('discovery-owner')
  await changeLanguage('en-US')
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
  apiClient.setAuthToken(null)
  native.restore()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const grant = {
  request_id: 'approval-id',
  verification_uri: 'https://aimlapi.com/agent/authorize?request=approval-id',
  expires_in: 60,
  interval: 3,
  requested_usd_limit_minor: 1250,
}
const key = () => document.querySelector<HTMLInputElement>('#discovery-key')!
async function render() {
  expect(supportsModelDiscovery('aimlapi.com')).toBe(true)
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <ModelDiscoveryDialog provider="aimlapi.com" close={close} />
      </QueryClientProvider>,
    ),
  )
}
it('only issues an owner-bound grant on click, opens the trusted URL, and fills the mask without submitting', async () => {
  const popup = {
    closed: false,
    opener: window as Window | null,
    location: { replace: vi.fn() },
    close: vi.fn(),
  }
  const open = vi
    .spyOn(window, 'open')
    .mockReturnValue(popup as unknown as Window)
  const post = vi
    .spyOn(apiClient, 'post')
    .mockResolvedValueOnce(grant)
    .mockResolvedValueOnce({ status: 'pending' })
    .mockResolvedValueOnce({ status: 'ready', api_key: 'granted' })
  await render()
  expect(post).not.toHaveBeenCalled()
  expect(open).not.toHaveBeenCalled()
  expect(button('Find models').disabled).toBe(true)
  await click(button('Connect account'))
  expect(post).toHaveBeenCalledWith(
    '/v1/llm/aimlapi/authorize/start',
    {},
    expect.objectContaining({ cache: 'no-store' }),
  )
  expect(popup.opener).toBeNull()
  expect(popup.location.replace).toHaveBeenCalledWith(grant.verification_uri)
  expect(document.body.textContent).toContain('$12.50')
  await click(button('Check approval'))
  expect(post).toHaveBeenCalledWith(
    '/v1/llm/aimlapi/authorize/poll',
    { request_id: 'approval-id' },
    expect.objectContaining({ cache: 'no-store' }),
  )
  expect(key().value).toBe('')
  await click(button('Check approval'))
  expect(key().value).toBe('granted')
  expect(key().type).toBe('password')
  expect(document.body.textContent).not.toContain('granted')
  expect(popup.close).toHaveBeenCalledTimes(1)
  expect(post).toHaveBeenCalledTimes(3)
  await change('discovery-url', 'https://other.invalid/v1')
  expect(key().value).toBe('')
  expect(button('Connect account')).toBeUndefined()
  await change('discovery-key', 'manual')
  expect(button('Find models').disabled).toBe(false)
})

it('keeps manual input when an approval result arrives after the key changes', async () => {
  vi.spyOn(window, 'open').mockReturnValue(null)
  const pending = Promise.withResolvers<unknown>()
  const post = vi
    .spyOn(apiClient, 'post')
    .mockResolvedValueOnce(grant)
    .mockReturnValueOnce(pending.promise)
  await render()
  await click(button('Connect account'))
  expect(
    document.querySelector('a[href*="/agent/authorize"]')?.getAttribute('rel'),
  ).toBe('noopener noreferrer')
  await click(button('Check approval'))
  await change('discovery-key', 'manual')
  expect(post.mock.calls[1]?.[2]?.signal?.aborted).toBe(true)
  await act(async () => pending.resolve({ status: 'ready', api_key: 'stale' }))
  expect(key().value).toBe('manual')
})

it.each(['expired', 'denied', 'cancelled'])(
  'stops polling on %s and retains manual setup',
  async (status) => {
    vi.spyOn(window, 'open').mockReturnValue(null)
    const post = vi
      .spyOn(apiClient, 'post')
      .mockResolvedValueOnce(grant)
      .mockResolvedValueOnce({ status })
    await render()
    vi.useFakeTimers()
    await click(button('Connect account'))
    await act(async () => vi.advanceTimersByTimeAsync(80000).then(() => {}))
    expect(post).toHaveBeenCalledTimes(2)
    expect(key().value).toBe('')
    expect(button('Connect account')).toBeTruthy()
    await change('discovery-key', 'manual')
    expect(button('Find models').disabled).toBe(false)
  },
)

it('does not visit off-site approval URLs or reuse a grant for a new owner', async () => {
  vi.spyOn(window, 'open').mockReturnValue(null)
  const post = vi
    .spyOn(apiClient, 'post')
    .mockResolvedValueOnce({
      ...grant,
      verification_uri:
        'https://aimlapi.com.evil.invalid/agent/authorize?request=approval-id',
    })
    .mockResolvedValueOnce(grant)
  await render()
  await click(button('Connect account'))
  expect(document.querySelector('a[href*="/agent/authorize"]')).toBeNull()
  await click(button('Connect account'))
  await act(async () => {
    useAuthStore.setState({ user: { id: 'someone-else' } as never })
  })
  expect(button('Check approval')).toBeUndefined()
  expect(post).toHaveBeenCalledTimes(2)
  expect(key().value).toBe('')
})
it('keeps the key field when the deployment has no partner id', async () => {
  vi.spyOn(window, 'open').mockReturnValue(null)
  vi.spyOn(apiClient, 'post').mockResolvedValue({ status: 'disabled' })
  await render()
  await click(button('Connect account'))
  expect(document.body.textContent).toContain('Account linking is off')
  await change('discovery-key', 'manual')
  expect(button('Find models').disabled).toBe(false)
})
