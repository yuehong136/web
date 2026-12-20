import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, useLayoutEffect } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { APIError } from '@/api/client'
import {
  imageEdits,
  type EditDraft,
  type EditState,
  type EditItem,
} from '@/api/image-edits'
import { useEditUsage } from '@/hooks/use-edit-request'
import { blankTask } from '@/pages/images/edit-geometry'
import type { ImageModel } from '@/pages/images/draft'
import { useEditSession, type Session } from '@/pages/images/use-edit-session'
import type { Studio } from '@/pages/images/use-version-studio'

const work = 'a'.repeat(32)
const base = 'b'.repeat(32)
const key = 'c'.repeat(32)
const file = 'd'.repeat(32)
const openai = 'e'.repeat(32)
const volc = 'f'.repeat(32)
const models = [
  { id: openai, image_generation: { edit_modes: ['whole', 'markup', 'mask'] } },
  { id: volc, image_generation: { edit_modes: ['whole'] } },
] as unknown as ImageModel[]
const setTextChanged = vi.fn()
const studio = {
  work: { id: work },
  leave: { setTextChanged },
  timeline: { items: [] },
} as unknown as Studio
let client: QueryClient
let root: Root
let edit: Session
let online: boolean
let stored: EditDraft
let count: number | undefined

function save(
  state: EditState,
  revision = 1,
  id = key,
  items: EditItem[] = [],
): EditDraft {
  stored = {
    id,
    state,
    revision,
    items,
    artwork_id: work,
    base_version_id: base,
    files: { [base]: file },
    updated_at: '2026-12-20T02:00:00Z',
  }
  return stored
}
function usage(requests: number) {
  return {
    draft_id: key,
    requests,
    successful: requests,
    generated_images: requests,
    unknown_costs: 0,
    cost_usd: requests ? requests * 0.05 : null,
  }
}
function Step({
  initial,
  preferred,
}: {
  initial?: string
  preferred?: string
}) {
  const session = useEditSession({
    studio,
    entry: { base, file },
    models,
    preferred,
    initial,
    fork: false,
    change: vi.fn(),
  })
  useLayoutEffect(() => {
    edit = session
  }, [session])
  return initial ? <Summary /> : null
}
function Summary() {
  const ledger = useEditUsage(work, key)
  useLayoutEffect(() => {
    count = ledger.data?.requests
  }, [ledger.data])
  return null
}
async function tick(ms = 2) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
}
async function open(initial?: string, preferred?: string) {
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <Step initial={initial} preferred={preferred} />
      </QueryClientProvider>,
    ),
  )
  await tick()
}
function write(prompt: string) {
  act(() => edit.patch({ ...edit.active, prompt }))
}
beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  root = createRoot(document.createElement('div'))
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  online = true
  count = undefined
  setTextChanged.mockReset()
  vi.spyOn(navigator, 'onLine', 'get').mockImplementation(() => online)
  vi.spyOn(imageEdits, 'create').mockImplementation(
    async (_, __, state, ___, fork) =>
      save(state, 1, fork ? '1'.repeat(32) : key),
  )
  vi.spyOn(imageEdits, 'get').mockImplementation(async () => stored)
  vi.spyOn(imageEdits, 'save').mockImplementation(async (row, state) =>
    save(state, row.revision + 1, row.id, row.items),
  )
  vi.spyOn(imageEdits, 'plan').mockRejectedValue(
    new Error('unexpected preflight'),
  )
  vi.spyOn(imageEdits, 'run').mockRejectedValue(
    new Error('unexpected paid run'),
  )
  vi.spyOn(imageEdits, 'usage').mockResolvedValue(usage(0))
})
afterEach(async () => {
  await act(async () => root.unmount())
  client.clear()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})
it('keeps newer instructions while an earlier create is pending and patches the acknowledged revision once', async () => {
  let ack!: () => void
  vi.mocked(imageEdits.create).mockImplementationOnce(
    async (_, __, state) =>
      new Promise((resolve) => {
        ack = () => resolve(save(state))
      }),
  )
  await open()
  write('first instruction')
  await tick(455)
  expect(edit.save.isPending).toBe(true)
  write('second instruction')
  await tick(600)
  expect(imageEdits.save).not.toHaveBeenCalled()
  await act(async () => ack())
  await tick()
  expect(edit.active.prompt).toBe('second instruction')
  expect(edit.pending).toBe(true)
  await tick(470)
  await tick()
  expect(imageEdits.create).toHaveBeenCalledTimes(1)
  expect(imageEdits.save).toHaveBeenCalledTimes(1)
  expect(vi.mocked(imageEdits.save).mock.calls[0][0].revision).toBe(1)
  expect(edit.row?.revision).toBe(2)
  expect(edit.row?.state.tasks[0].prompt).toBe('second instruction')
  expect(edit.synced).toBe(true)
  expect(setTextChanged).toHaveBeenLastCalledWith(false)
})
it('defers IME and offline work, then reuses the interrupted create key without starting a paid run', async () => {
  vi.mocked(imageEdits.create).mockRejectedValueOnce(new TypeError('offline'))
  await open()
  act(() => edit.compose(true))
  write('橙')
  await tick(660)
  online = false
  act(() => {
    window.dispatchEvent(new Event('offline'))
    edit.compose(false)
  })
  write('橙花')
  await tick(750)
  expect(imageEdits.create).not.toHaveBeenCalled()
  online = true
  act(() => {
    window.dispatchEvent(new Event('online'))
  })
  await tick(480)
  await tick(900)
  expect(imageEdits.create).toHaveBeenCalledTimes(1)
  expect(edit.save.error).toBeInstanceOf(TypeError)
  await act(async () => edit.sync())
  await tick()
  const calls = vi.mocked(imageEdits.create).mock.calls
  expect(calls).toHaveLength(2)
  expect(calls[0][3]).toBe(calls[1][3])
  expect(edit.row?.state.tasks[0].prompt).toBe('橙花')
  expect(imageEdits.run).not.toHaveBeenCalled()
})
it('keeps the local state on conflict and forks without a second write to the other tab', async () => {
  await open()
  write('original')
  await tick(480)
  await tick()
  vi.mocked(imageEdits.save).mockRejectedValueOnce(
    new APIError(412, 'changed', 'changed'),
  )
  write('mine')
  await tick(480)
  await tick()
  expect(edit.conflict).toBe(true)
  await act(async () => edit.sync())
  expect(imageEdits.save).toHaveBeenCalledTimes(1)
  await act(async () => edit.sync(true))
  await tick()
  expect(edit.row?.id).not.toBe(key)
  expect(edit.synced).toBe(true)
  expect(edit.active.prompt).toBe('mine')
  expect(
    vi.mocked(imageEdits.create).mock.calls.map((call) => call[4]),
  ).toEqual([false, true])
  expect(imageEdits.run).not.toHaveBeenCalled()
})
it('respects an explicit whole-image-only choice and blocks unsupported annotation preflight', async () => {
  await open(undefined, volc)
  expect(edit.model?.id).toBe(volc)
  act(() =>
    edit.patch({
      ...edit.active,
      marks: [
        {
          kind: 'pin',
          points: [{ x: 3000, y: 2500 }],
          note: 'leaf',
          width: 100,
        },
      ],
    }),
  )
  await tick(480)
  await tick()
  expect(edit.synced).toBe(true)
  expect(edit.issue(edit.selected)).toBe('unsupported')
  await act(async () => edit.review(edit.selected))
  expect(imageEdits.plan).not.toHaveBeenCalled()
  expect(imageEdits.run).not.toHaveBeenCalled()
  expect(edit.model?.id).toBe(volc)
})
it('refreshes an open usage report when an attempt finishes and never reselects prior attempts on reload', async () => {
  const first = { ...blankTask(base), prompt: 'first' }
  const second = { ...blankTask(base), prompt: 'second' }
  const running: EditItem = {
    id: '1'.repeat(32),
    run_id: '2'.repeat(32),
    task_id: first.id,
    version_id: base,
    batch_id: '3'.repeat(32),
    file_id: null,
    accepted_version_id: null,
    revision: 3,
    state: 'running',
    stale: false,
    error_code: null,
    model_name: 'image',
    created_at: '2026-12-20T02:01:00Z',
    original: null,
  }
  const state = { model_id: openai, tasks: [first, second] }
  save(state, 3, key, [running])
  await open(key)
  await tick()
  expect(edit.activity).toBe(true)
  expect(edit.selected).toHaveLength(0)
  expect(count).toBe(0)
  vi.mocked(imageEdits.usage).mockResolvedValue(usage(1))
  save(state, 3, key, [{ ...running, state: 'ready', file_id: '4'.repeat(32) }])
  await tick(1530)
  await tick()
  expect(edit.activity).toBe(false)
  expect(edit.ready).toHaveLength(0)
  expect(edit.selected).toHaveLength(0)
  expect(count).toBe(1)
  expect(imageEdits.run).not.toHaveBeenCalled()
  expect(imageEdits.create).not.toHaveBeenCalled()
})
