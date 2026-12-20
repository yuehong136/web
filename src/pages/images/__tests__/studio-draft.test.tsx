import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, useLayoutEffect } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { APIError } from '@/api/client'
import type { ImageBatch } from '@/api/image-generations'
import {
  imageLayouts,
  type DraftState,
  type LayoutDraft,
} from '@/api/image-layouts'
import { originalPictures } from '@/pages/images/finished-image-picker'
import {
  useStudioDraft,
  type StudioDraft,
} from '@/pages/images/use-studio-draft'
import { useAuthStore } from '@/stores/auth'

const work = 'a'.repeat(32)
const base = 'b'.repeat(32)
const key = 'c'.repeat(32)
const other = 'd'.repeat(32)
const originalUser = useAuthStore.getState().user
let client: QueryClient
let root: Root
let draft: StudioDraft
let online: boolean

function copy(
  state: DraftState,
  revision = 1,
  id = key,
  baseId = base,
): LayoutDraft {
  return {
    state,
    revision,
    id,
    candidate: null,
    base_version_id: baseId,
    updated_at: '2026-12-19T14:00:00Z',
  }
}
function Editor({
  version,
  initialDraft,
}: {
  version: string
  initialDraft?: string
}) {
  const current = useStudioDraft(work, version, undefined, true, initialDraft)
  useLayoutEffect(() => {
    draft = current
  }, [current])
  return null
}
async function advance(ms = 1) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
}
async function open(version = base, initialDraft?: string) {
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <Editor version={version} initialDraft={initialDraft} />
      </QueryClientProvider>,
    ),
  )
  await advance()
}
async function enter() {
  act(() => draft.enter())
  await advance(255)
  await advance()
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  root = createRoot(document.createElement('div'))
  client = new QueryClient()
  online = true
  vi.spyOn(navigator, 'onLine', 'get').mockImplementation(() => online)
  vi.spyOn(imageLayouts, 'list').mockResolvedValue([])
  vi.spyOn(imageLayouts, 'create').mockImplementation(
    async (_, version, state) => copy(state, 1, key, version),
  )
  vi.spyOn(imageLayouts, 'save').mockImplementation(async (_, row, state) =>
    copy(state, row.revision + 1, row.id, row.base_version_id),
  )
})
afterEach(async () => {
  await act(async () => root.unmount())
  client.clear()
  useAuthStore.setState({ user: originalUser })
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('keeps edits typed during a save and writes them once against the new revision', async () => {
  let ack!: () => void
  vi.mocked(imageLayouts.create).mockImplementationOnce(
    async (_, __, state) =>
      new Promise((resolve) => {
        ack = () => resolve(copy(state))
      }),
  )
  await open()
  await enter()
  expect(draft.writing).toBe(true)
  act(() => draft.patch('wide', { focus_x: 0.8 }))
  await advance(700)
  expect(imageLayouts.save).not.toHaveBeenCalled()
  await act(async () => ack())
  await advance()
  expect(draft.live.boards[1].focus_x).toBe(0.8)
  expect(draft.synced).toBe(false)
  await advance(425)
  await advance()
  expect(imageLayouts.save).toHaveBeenCalledTimes(1)
  expect(vi.mocked(imageLayouts.save).mock.calls[0][1].revision).toBe(1)
  expect(draft.confirmed?.revision).toBe(2)
  expect(draft.synced).toBe(true)
})
it('preserves unsynced changes on a 412 and forks the local draft with a fresh id for every confirmed copy', async () => {
  await open()
  await enter()
  vi.mocked(imageLayouts.save).mockRejectedValueOnce(
    new APIError(412, 'changed', 'changed'),
  )
  act(() => draft.patch('story', { selected: false }))
  await advance(425)
  await advance(1000)
  expect(draft.conflict && draft.unsynced).toBe(true)
  expect(imageLayouts.save).toHaveBeenCalledTimes(1)
  act(() => draft.fork())
  await advance()
  expect(draft.synced).toBe(true)
  expect(draft.live.boards[2].selected).toBe(false)
  act(() => draft.fork())
  await advance()
  const calls = vi.mocked(imageLayouts.create).mock.calls
  expect(calls.map((c) => c[4])).toEqual([false, true, true])
  expect(calls[1][3]).not.toBe(calls[2][3])
})
it('does not write while offline and reuses an interrupted request only for the same payload', async () => {
  vi.mocked(imageLayouts.create).mockRejectedValueOnce(
    new TypeError('interrupted'),
  )
  await open()
  online = false
  act(() => window.dispatchEvent(new Event('offline')))
  await enter()
  expect(draft.unsynced).toBe(true)
  expect(imageLayouts.create).not.toHaveBeenCalled()
  online = true
  act(() => window.dispatchEvent(new Event('online')))
  await advance(250)
  await advance()
  expect(draft.failure).toBeInstanceOf(TypeError)
  act(() => draft.retry())
  await advance()
  const calls = vi.mocked(imageLayouts.create).mock.calls
  expect(calls[0][3]).toBe(calls[1][3])
  expect(draft.synced).toBe(true)
})
it('restores a saved revision on entry, suppressing an extra create and auto-save', async () => {
  await open()
  const saved = copy(draft.live, 8)
  saved.state = structuredClone(saved.state)
  saved.state.boards[0].focus_x = 0.96
  vi.mocked(imageLayouts.list).mockResolvedValue([saved])
  vi.spyOn(imageLayouts, 'get').mockResolvedValue(saved)
  await act(async () => {
    await draft.list.refetch()
  })
  await advance()
  await enter()
  await advance(600)
  expect(draft.active && draft.synced).toBe(true)
  expect(draft.live.boards[0].focus_x).toBe(0.96)
  expect(imageLayouts.create).not.toHaveBeenCalled()
  expect(imageLayouts.save).not.toHaveBeenCalled()
})
it('opens the gallery-linked draft once even when another draft is more recent', async () => {
  await open()
  const saved = copy(structuredClone(draft.live), 8)
  saved.state.boards[1].title = null
  saved.state.boards[1].focus_x = 0.22
  vi.mocked(imageLayouts.list).mockResolvedValue([
    copy(draft.live, 9, other),
    saved,
  ])
  vi.spyOn(imageLayouts, 'get').mockResolvedValue(saved)
  await act(async () => {
    await draft.list.refetch()
  })
  await advance()
  expect(draft.current).toBe(other)
  await open(base, key)
  await advance(700)
  expect(imageLayouts.get).toHaveBeenCalledWith(work, base, key)
  expect(draft.active && draft.synced).toBe(true)
  expect(draft.live.boards[1].focus_x).toBe(0.22)
  act(() => draft.exit())
  await open(base, key)
  await advance(700)
  expect(draft.active).toBe(false)
  expect(imageLayouts.get).toHaveBeenCalledTimes(1)
  expect(imageLayouts.create).not.toHaveBeenCalled()
  expect(imageLayouts.save).not.toHaveBeenCalled()
})
it.each(['version', 'owner'])(
  'ignores a late create after switching %s and permits saving the new context',
  async (mode) => {
    let late!: () => void
    vi.mocked(imageLayouts.create).mockImplementationOnce(
      async (_, __, state) =>
        new Promise((resolve) => {
          late = () => resolve(copy(state, 1, other))
        }),
    )
    await open()
    act(() => draft.patch('square', { focus_x: 0.1 }))
    await advance(260)
    if (mode === 'version') await open(other)
    else
      act(() =>
        useAuthStore.setState({
          user: { id: other } as NonNullable<typeof originalUser>,
        }),
      )
    expect(draft.live.boards[0].focus_x).toBe(0.5)
    await enter()
    expect(draft.confirmed?.id).toBe(key)
    await act(async () => late())
    await advance()
    expect(draft.confirmed?.id).toBe(key)
    expect(draft.list.data?.map((i) => i.id)).toEqual([key])
    expect(draft.synced).toBe(true)
  },
)
it('never exposes split fragments or unapproved backgrounds as finished originals', () => {
  const batch = {
    state: 'succeeded',
    params: {},
    images: [{ id: key }, { id: other, layer: { z_index: 1 } }],
  } as ImageBatch
  expect(originalPictures(batch).map((i) => i.id)).toEqual([key])
  expect(
    originalPictures({ ...batch, params: { layer_decomposition: true } }),
  ).toEqual([])
  expect(originalPictures({ ...batch, background_candidate: true })).toEqual([])
  expect(originalPictures({ ...batch, edit_candidate: true })).toEqual([])
  expect(originalPictures({ ...batch, state: 'failed' })).toEqual([])
})
