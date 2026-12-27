import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { agentAPI } from '@/api/agent'
import {
  DocumentPipelineSelector,
  NewDatasetPipelineSelector,
} from '@/components/knowledge/document-parser/selectors'
import { useAuthStore } from '@/stores/auth'
import { setProductLanguage } from '@/locales/i18n'
import type { AgentListResponse } from '@/types/agent'

let root: Root
let container: HTMLDivElement
let client: QueryClient
const request = vi.fn<typeof agentAPI.listAgents>()
const change = vi.fn()
const id = 'a'.repeat(32)
const originalScroll = Element.prototype.scrollIntoView
beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  Element.prototype.scrollIntoView = () => {}
  await setProductLanguage('en-US')
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  client = new QueryClient()
  request.mockReset()
  change.mockClear()
  vi.spyOn(agentAPI, 'listAgents').mockImplementation(request)
})
afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  client.clear()
  Element.prototype.scrollIntoView = originalScroll
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})
const page = (title: string, tenant = 'owner', total = 1) =>
  ({
    total,
    canvas: [
      { id, tenant_id: tenant, title, canvas_category: 'dataflow_canvas' },
    ],
  }) as AgentListResponse
const input = () =>
  container.querySelector<HTMLInputElement>('[role="combobox"]')!
async function waitFor(check: () => void) {
  await vi.waitFor(
    async () => {
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 0))
      })
      check()
    },
    { timeout: 10000 },
  )
}
async function render(value = '', actorKey = 1, tenantId = 'owner') {
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <DocumentPipelineSelector
          value={value}
          onChange={change}
          actorKey={actorKey}
          tenantId={tenantId}
          datasetId="dataset"
          disabled={false}
        />
      </QueryClientProvider>,
    ),
  )
  await waitFor(() => expect(input()).toBeTruthy())
}
async function open() {
  await act(async () => {
    input().focus()
    input().dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'ArrowDown',
        bubbles: true,
        cancelable: true,
      }),
    )
  })
}
async function click(text: string) {
  const action = [
    ...document.querySelectorAll<HTMLElement>('button,[role="option"]'),
  ].find((node) => node.textContent === text)!
  await act(async () => action.click())
}

it('fetches only on open and can page past an empty tenant-filtered page', async () => {
  request.mockImplementation(async (params) =>
    params?.page === 1
      ? page('Foreign', 'outside', 51)
      : page('Available', 'owner', 51),
  )
  await render()
  expect(request).not.toHaveBeenCalled()
  await open()
  await waitFor(() =>
    expect(document.body.textContent).toContain(
      'No matching pipelines on this page.',
    ),
  )
  expect(document.body.textContent).not.toContain('Foreign')
  await click('Next')
  await waitFor(() =>
    expect(document.querySelector('[role="option"]')?.textContent).toBe(
      'Available',
    ),
  )
  expect(request).toHaveBeenNthCalledWith(2, {
    page: 2,
    page_size: 50,
    keywords: '',
    canvas_category: 'dataflow_canvas',
  })
  await click('Available')
  expect(change.mock.calls).toEqual([[id]])
  await render(id)
  expect(input().value).toBe('Available')
  expect(request).toHaveBeenCalledTimes(2)
})

it('retries a failed saved-value lookup without leaking errors, then scopes names to actor and tenant', async () => {
  request
    .mockRejectedValueOnce(new Error('PRIVATE DETAIL'))
    .mockResolvedValueOnce(page('Initial'))
    .mockResolvedValueOnce(page('Changed actor'))
    .mockResolvedValueOnce(page('Changed tenant', 'other'))
  await render(id)
  await waitFor(() => expect(container.textContent).toContain('Retry'))
  expect(container.textContent).toContain(id)
  expect(container.textContent).not.toContain('PRIVATE')
  await click('Retry')
  await waitFor(() => expect(input().value).toBe('Initial'))
  await render(id, 2)
  await waitFor(() => expect(input().value).toBe('Changed actor'))
  await render(id, 2, 'other')
  await waitFor(() => expect(input().value).toBe('Changed tenant'))
  expect(change).not.toHaveBeenCalled()
})

it('isolates the creation draft lookup when the session changes in one tenant', async () => {
  const original = useAuthStore.getState().token
  const otherSession = 'temporary-session'
  request
    .mockResolvedValueOnce(page('First session'))
    .mockResolvedValueOnce(page('Second session'))
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <NewDatasetPipelineSelector
          value={id}
          onChange={change}
          tenantId="owner"
          disabled={false}
        />
      </QueryClientProvider>,
    ),
  )
  await waitFor(() => expect(input()?.value).toBe('First session'))
  try {
    await act(async () => useAuthStore.setState({ token: otherSession }))
    await waitFor(() => expect(input()?.value).toBe('Second session'))
    const keys = client
      .getQueryCache()
      .getAll()
      .map((query) => query.queryKey)
    expect(JSON.stringify(keys)).not.toContain(otherSession)
    expect(change).not.toHaveBeenCalled()
  } finally {
    await act(async () => {
      root.render(null)
    })
    useAuthStore.setState({ token: original })
  }
})

it('lets the server filter and retries the same query without mutating the draft ID', async () => {
  request
    .mockResolvedValueOnce(page('Old title'))
    .mockRejectedValueOnce(new Error('PRIVATE DETAIL'))
    .mockResolvedValueOnce(page('Remote alias'))
  await render(id)
  await waitFor(() => expect(input().value).toBe('Old title'))
  await open()
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(input(), 'document')
    input().dispatchEvent(
      new InputEvent('input', { bubbles: true, inputType: 'insertText' }),
    )
  })
  await waitFor(() =>
    expect(document.querySelector('[role="alert"]')?.textContent).toContain(
      'Could not load pipelines',
    ),
  )
  expect(document.body.textContent).not.toContain('PRIVATE')
  await click('Retry')
  await waitFor(() =>
    expect(document.querySelector('[role="option"]')?.textContent).toBe(
      'Remote alias',
    ),
  )
  expect(request.mock.calls.map(([params]) => params?.keywords)).toEqual([
    '',
    'document',
    'document',
  ])
  expect(change).not.toHaveBeenCalled()
})
