import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { changeLanguage } from '@/locales/i18n'
import { ChannelRow } from '../components/channel-row'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  channelAPI,
  type ChannelPairing,
  type ChatChannel,
} from '@/api/channel'
import { apiClient } from '@/api/client'
import { useChannelPairing } from '@/hooks/use-channel-pairing'
import { useAuthStore } from '@/stores/auth'

it('uses one native action button and respects its busy state', async () => {
  await changeLanguage('en-US')
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  const container = document.createElement('ul')
  document.body.append(container)
  const root = createRoot(container)
  const channel: ChatChannel = {
    id: 'channel',
    name: 'Draft bot',
    channel: 'unknown-provider',
    config: {},
    status: '0',
    generation: 1,
    secret: { configured: true, version: 1 },
    binding: null,
  }
  const callbacks = { onEdit: vi.fn(), onToggle: vi.fn(), onDelete: vi.fn() }
  try {
    await act(async () =>
      root.render(<ChannelRow channel={channel} busy={false} {...callbacks} />),
    )
    expect(container.querySelectorAll('button')).toHaveLength(1)
    expect(container.querySelector('button button')).toBeNull()
    const trigger = container.querySelector('button')!
    trigger.focus()
    expect(document.activeElement).toBe(trigger)
    await act(async () => trigger.click())
    const edit = Array.from(document.querySelectorAll('button')).find(
      (button) => button.textContent?.trim() === 'Edit',
    )!
    expect(edit).toBeTruthy()
    await act(async () => edit.click())
    expect(callbacks.onEdit).toHaveBeenCalledWith(channel)
    await act(async () =>
      root.render(<ChannelRow channel={channel} busy {...callbacks} />),
    )
    expect(container.querySelector('button')?.disabled).toBe(true)
  } finally {
    await act(async () => root.unmount())
    container.remove()
  }
})

it('accepts only the explicit WhatsApp pairing form without credential fields', async () => {
  const qr = {
    provider: 'whatsapp',
    pairing: 'qr',
    form: { version: 1, fields: [] },
  }
  const get = vi.spyOn(apiClient, 'get').mockResolvedValue({
    items: [
      { ...qr, pairing: null },
      { ...qr, provider: 'telegram' },
      { ...qr, form: undefined },
      { ...qr, form: { version: 99, fields: [] } },
      qr,
    ],
  })
  try {
    expect((await channelAPI.listProviders()).items).toEqual([qr])
    const signal = new AbortController().signal
    await channelAPI.pairing(
      'channel/1',
      { binding_id: 'bound', generation: 4 },
      signal,
    )
    expect(get).toHaveBeenLastCalledWith(
      '/chat-channels/channel%2F1/pairing',
      expect.objectContaining({
        cache: 'no-store',
        signal,
        params: { binding_id: 'bound', generation: 4 },
      }),
    )
  } finally {
    get.mockRestore()
  }
})

const scope = { binding_id: 'bound', generation: 4 }
const response = (): ChannelPairing => ({
  ...scope,
  status: 'qr',
  qr_data_url: 'data:image/png;base64,iVBORw0KGgoAAAA=',
  expires_at: Date.now() / 1000 + 3,
})

it('keeps the QR out of Query and expires it even with a hung poll, then rejects a different binding generation', async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  const root = createRoot(document.createElement('div'))
  const client = new QueryClient()
  vi.useFakeTimers()
  let finish!: (value: ChannelPairing) => void
  const second = new Promise<ChannelPairing>((resolve) => {
    finish = resolve
  })
  const request = vi
    .spyOn(channelAPI, 'pairing')
    .mockResolvedValueOnce(response())
    .mockReturnValueOnce(second)
    .mockResolvedValueOnce({
      ...response(),
      qr_data_url: 'https://example.invalid/not-an-image',
    })
    .mockRejectedValueOnce({
      details: { error_code: 'CHANNEL_NOT_ACCESSIBLE' },
    })
    .mockRejectedValueOnce({
      details: { error_code: 'INVALID_CHANNEL_CONFIGURATION' },
    })
    .mockResolvedValueOnce({ ...response(), status: 'connected' })
    .mockResolvedValueOnce({ ...response(), status: 'error' })
    .mockImplementationOnce(async () => response())
  let panel!: ReturnType<typeof useChannelPairing>
  function Panel() {
    panel = useChannelPairing('channel', scope)
    return null
  }
  const tick = async (ms: number) => {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(ms)
    })
  }
  try {
    await act(async () =>
      root.render(
        <QueryClientProvider client={client}>
          <Panel />
        </QueryClientProvider>,
      ),
    )
    await tick(10)
    expect(panel.status).toBe('qr')
    expect(Boolean(panel.src)).toBe(true)
    expect(JSON.stringify(client.getQueriesData({})).includes('base64')).toBe(
      false,
    )
    await tick(3000)
    expect(request).toHaveBeenCalledTimes(2)
    expect(panel.src).toBeUndefined()
    expect(panel.status).toBe('expired')
    await act(async () => finish({ ...response(), generation: 3 }))
    await tick(10)
    expect(panel.status).toBe('changed')
    for (const status of ['unavailable', 'denied', 'changed', 'connected']) {
      await act(async () => panel.refresh())
      await tick(10)
      expect(panel.status).toBe(status)
      expect(panel.src).toBeUndefined()
    }
    await tick(2010)
    expect(panel.status).toBe('error')
    expect(panel.src).toBeUndefined()
    await tick(4010)
    expect(panel.status).toBe('qr')
    expect(Boolean(panel.src)).toBe(true)
  } finally {
    await act(async () => root.unmount())
    client.clear()
    request.mockRestore()
    vi.useRealTimers()
  }
})

it('only requests pairing on demand, aborting on scope changes and logout', async () => {
  await changeLanguage('en-US')
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  const container = document.createElement('ul')
  document.body.append(container)
  const root = createRoot(container)
  const client = new QueryClient()
  const request = vi
    .spyOn(channelAPI, 'pairing')
    .mockImplementation(() => new Promise(() => {}))
  const previous = useAuthStore.getState()
  useAuthStore.setState({ isAuthenticated: true })
  const channel: ChatChannel = {
    id: 'one',
    channel: 'whatsapp',
    status: 1,
    generation: 9,
    name: 'Customer care',
    secret: { configured: false, version: null },
    config: {},
    binding: {
      id: scope.binding_id,
      generation: scope.generation,
      target_type: 'multirag.dialog',
      target_id: 'target',
      target_revision_id: null,
      enabled: true,
      policy: {},
    },
  }
  const render = async (item: ChatChannel) =>
    act(async () =>
      root.render(
        <QueryClientProvider client={client}>
          <ChannelRow
            channel={item}
            busy={false}
            qrPairing
            onEdit={vi.fn()}
            onDelete={vi.fn()}
            onToggle={vi.fn()}
          />
        </QueryClientProvider>,
      ),
    )
  try {
    await render(channel)
    expect(request).not.toHaveBeenCalled()
    await act(async () => container.querySelector('button')!.click())
    expect(request).toHaveBeenCalledWith('one', scope, expect.any(AbortSignal))
    await render({ ...channel, id: 'two' })
    expect(request.mock.calls[0][2].aborted).toBe(true)
    expect(document.querySelector('[role="dialog"]')).toBeNull()
    await act(async () => container.querySelector('button')!.click())
    await act(async () => useAuthStore.setState({ isAuthenticated: false }))
    expect(request.mock.calls[1][2].aborted).toBe(true)
    expect(document.querySelector('[role="dialog"]')).toBeNull()
  } finally {
    await act(async () => root.unmount())
    useAuthStore.setState(previous)
    request.mockRestore()
    client.clear()
    container.remove()
  }
})
