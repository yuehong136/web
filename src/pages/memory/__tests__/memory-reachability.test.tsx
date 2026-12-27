import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { memoryAPI } from '@/api/memory'
import { MemorySidebar } from '@/components/memory/MemorySidebar'
import {
  MemoryManagedStatus,
  unavailableMemoryWrites,
} from '@/components/memory/memory-managed-status'
import { MemoryRecallPanel } from '@/components/memory/memory-recall-panel'
import { MemoryTime, parseMemoryTime } from '@/components/memory/memory-time'
import { setProductLanguage } from '@/locales/i18n'
import type { Memory, MemoryMessage } from '@/types/memory'
import type { MemoryCapabilities } from '@/types/memory-revisions'
import { MemorySearch } from '../detail/memory-search'
import { MemoryCompactionPage } from '../memory-compaction-page'
import { MemoryMaintenancePage } from '../memory-maintenance-page'
import { MemoryStartupPage } from '../memory-startup-page'
import { MemoryVerificationPage } from '../memory-verification-page'

let host: HTMLDivElement, root: Root, client: QueryClient
beforeEach(async () => {
  Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true)
  await setProductLanguage('en-US')
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
})
afterEach(async () => {
  await act(async () => root.unmount())
  client.clear()
  host.remove()
  vi.useRealTimers()
  vi.restoreAllMocks()
})
const render = (node: React.ReactNode, path = '/') =>
  act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={[path]}>{node}</MemoryRouter>
      </QueryClientProvider>,
    ),
  )
const links = () =>
  [...host.querySelectorAll('a')].map((link) => link.textContent?.trim())
const sidebar = (
  <MemorySidebar
    memory={{ id: 'bank', name: 'Bank' } as Memory}
    memoryId="bank"
  />
)
const extras = [
  'Maintenance',
  'Verification',
  'Opening brief',
  'Condense conversations',
]
const writes = (over: Partial<NonNullable<MemoryCapabilities['writes']>>) =>
  ({
    writes: {
      supported: true,
      append: true,
      automatic_extraction: true,
      fifo: true,
      publication_state: 'operation',
      queue_replay: 'stable_task_id',
      untracked_legacy_tasks: 'operator_attestation',
      ...over,
    },
  }) as MemoryCapabilities

it('lists only what this memory offers, and hides nothing before that is known', async () => {
  let answer: (value: MemoryCapabilities) => void = () => {}
  vi.spyOn(memoryAPI.revision, 'capabilities').mockReturnValue(
    new Promise((resolve) => {
      answer = resolve
    }),
  )
  await render(sidebar)
  for (const name of extras) expect(links()).toContain(name)
  await act(async () =>
    answer({
      verification: { supported: true },
      startup_context: { supported: false },
    } as MemoryCapabilities),
  )
  await vi.waitFor(() => expect(links()).not.toContain('Maintenance'))
  expect(links()).toEqual(
    expect.arrayContaining([
      'Memory workspace',
      'Settings & policies',
      'Verification',
      'Activity',
    ]),
  )
  expect(links()).not.toContain('Opening brief')
  expect(links()).not.toContain('Condense conversations')
})

it('offers a way to recover, and nothing else, for a memory that may be gone', async () => {
  const read = vi.spyOn(memoryAPI.revision, 'capabilities')
  await render(<MemorySidebar memory={null} memoryId="bank" recoveryOnly />)
  expect(links()).toEqual(['All memory banks', 'Activity'])
  expect(host.textContent).toContain('bank')
  expect(read).not.toHaveBeenCalled()

  // Known to be there: its sections are back, still without asking.
  await render(<MemorySidebar memory={null} memoryId="bank" cachedOnly />)
  for (const name of extras) expect(links()).toContain(name)
  expect(read).not.toHaveBeenCalled()
})

it('keeps every section when the capabilities cannot be read', async () => {
  vi.spyOn(memoryAPI.revision, 'capabilities').mockRejectedValue(new Error('x'))
  await render(sidebar)
  await vi.waitFor(() =>
    expect(memoryAPI.revision.capabilities).toHaveBeenCalled(),
  )
  for (const name of extras) expect(links()).toContain(name)
})

it('names the writes that do not work instead of listing the ones that do', async () => {
  expect(unavailableMemoryWrites(writes({}))).toEqual([])
  expect(unavailableMemoryWrites(writes({ fifo: false }))).toEqual(['fifo'])
  expect(unavailableMemoryWrites({})).toEqual([
    'append',
    'automatic_extraction',
    'fifo',
  ])
  await render(<MemoryManagedStatus capabilities={writes({ fifo: false })} />)
  const trigger = host.querySelector<HTMLButtonElement>(
    'button[aria-label="Changes and writing"]',
  )!
  await act(async () => trigger.click())
  await vi.waitFor(() =>
    expect(document.body.textContent).toContain(
      'Removing the oldest records when full: Unavailable',
    ),
  )
  expect(document.body.textContent).toContain('New conversations: Supported')
})

it('reads the server clock in its own zone and shows the time of the reader', async () => {
  // Rows carry the server's clock without a zone, receipts carry an offset.
  expect(parseMemoryTime('2026-11-16 21:00:00')).toBe(
    Date.parse('2026-11-16T13:00:00Z'),
  )
  expect(parseMemoryTime('2026-11-16T13:00:00+00:00')).toBe(
    Date.parse('2026-11-16T13:00:00Z'),
  )
  expect(parseMemoryTime('soon')).toBeNull()

  vi.useFakeTimers({ now: Date.parse('2026-11-16T16:00:00Z') })
  await render(
    <>
      <MemoryTime value="2026-11-16 21:00:00" />
      <MemoryTime value="soon" />
      <MemoryTime value="None" />
    </>,
  )
  const [known, unknown, ...rest] = host.querySelectorAll('time')
  expect(known.dateTime).toBe('2026-11-16T13:00:00.000Z')
  expect(known.textContent).toMatch(/3 hours ago/)
  expect(known.title).toContain('2026')
  expect(unknown.textContent).toBe('soon')
  expect(rest).toHaveLength(0)
})

it('asks the question typed above the list as soon as the answers open', async () => {
  const found = vi.fn()
  await render(<MemorySearch onSearch={found} />)
  const box = host.querySelector<HTMLInputElement>('input[type="search"]')!
  const submit = () =>
    act(async () => {
      box.form!.dispatchEvent(
        new Event('submit', { bubbles: true, cancelable: true }),
      )
    })
  await submit()
  expect(found).not.toHaveBeenCalled()
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(box, '  green tea ')
    box.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await submit()
  expect(found).toHaveBeenCalledExactlyOnceWith('green tea')

  const search = vi
    .spyOn(memoryAPI.message, 'search')
    .mockResolvedValue([
      { message_id: 11, memory_id: 'bank', content: 'Likes green tea' },
    ] as MemoryMessage[])
  const panel = (ask?: { query: string }) => (
    <MemoryRecallPanel
      memoryId="bank"
      open
      ask={ask}
      onOpenChange={vi.fn()}
      onInspect={vi.fn()}
    />
  )
  await render(panel())
  expect(search).not.toHaveBeenCalled()
  await render(panel({ query: 'green tea' }))
  await vi.waitFor(() =>
    expect(document.body.textContent).toContain('Likes green tea'),
  )
  expect(search.mock.calls[0][0]).toMatchObject({
    memory_id: ['bank'],
    query: 'green tea',
  })
  expect(
    document.querySelector<HTMLInputElement>('#memory-recall-query')!.value,
  ).toBe('green tea')
})

it.each([
  ['maintenance', MemoryMaintenancePage, 'Memories cannot be organized'],
  ['verification', MemoryVerificationPage, 'Verification cannot be used'],
  ['startup', MemoryStartupPage, 'An opening brief cannot be made'],
  ['compaction', MemoryCompactionPage, 'Conversations cannot be condensed'],
])(
  'explains an old %s link and leads back to the memory',
  async (path, Page, reason) => {
    vi.spyOn(memoryAPI.revision, 'capabilities').mockResolvedValue({})
    await render(
      <Routes>
        <Route path={`/memory/:id/${path}`} element={<Page />} />
      </Routes>,
      `/memory/bank/${path}`,
    )
    await vi.waitFor(() => expect(host.textContent).toContain(reason))
    expect(host.querySelector('form, textarea')).toBeNull()
    expect(links()).toEqual(['Open memory workspace'])
    expect(host.querySelector('a')!.getAttribute('href')).toBe('/memory/bank')
  },
)
