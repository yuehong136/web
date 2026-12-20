import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, useLayoutEffect } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { beforeEach, afterEach, it, vi, expect } from 'vitest'
import { APIError } from '@/api/client'
import {
  imageSeries,
  type ImageSeries,
  type SeriesProof,
} from '@/api/image-series'
import { useSeriesRecord, useSeriesProofs } from '@/hooks/use-series-request'
import { change, newRow, toggle } from '@/pages/images/series-sheet'
import {
  useSeriesDocument,
  type SeriesDocument,
} from '@/pages/images/use-series-document'

const work = 'a'.repeat(32),
  id = 'b'.repeat(32),
  field = 'c'.repeat(32)
let root: Root, client: QueryClient, doc: SeriesDocument
let initial: ImageSeries
function Inner({ data, online }: { data: ImageSeries; online: boolean }) {
  const current = useSeriesDocument(data, online, false)
  useSeriesProofs(
    data,
    current.sheet.rows[0].id,
    new Set(),
    current.synced,
    false,
  )
  useLayoutEffect(() => {
    doc = current
  }, [current])
  return null
}
function Mount({ online }: { online: boolean }) {
  const record = useSeriesRecord(work, id)
  return record.data ? <Inner data={record.data} online={online} /> : null
}
async function advance(ms = 1) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
}
async function show(online = true) {
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <Mount online={online} />
      </QueryClientProvider>,
    ),
  )
  await advance()
  await advance()
}
beforeEach(async () => {
  vi.useFakeTimers()
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  root = createRoot(document.createElement('div'))
  client = new QueryClient()
  initial = {
    id,
    artwork_id: work,
    template_id: 'd'.repeat(32),
    revision: 1,
    template_name: 'T',
    base_version_id: 'e'.repeat(32),
    updated_at: new Date().toISOString(),
    fields: [],
    objects: [],
    runs: [],
    layered: true,
    protected_count: 0,
    has_background: false,
    sheet: { schema_version: 1, name: 'T', rows: [newRow(0), newRow(1)] },
  }
  vi.spyOn(imageSeries, 'get').mockResolvedValue(initial)
  vi.spyOn(imageSeries, 'plan').mockImplementation(
    async (_, __, ___, row_id) => ({ row_id }) as SeriesProof,
  )
  vi.spyOn(imageSeries, 'save').mockImplementation(async (previous, sheet) => ({
    ...previous,
    revision: previous.revision + 1,
    sheet: structuredClone(sheet),
  }))
  await show()
})
afterEach(async () => {
  await act(async () => root.unmount())
  client.clear()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})
it('saves newer edits against the acknowledgement and excludes private values from query keys', async () => {
  let ack!: () => void
  vi.mocked(imageSeries.save).mockImplementationOnce(
    (previous, sheet) =>
      new Promise((resolve) => {
        ack = () => resolve({ ...previous, sheet, revision: 2 })
      }),
  )
  act(() => doc.patch({ ...doc.sheet, name: 'North' }))
  await advance(500)
  act(() =>
    doc.update(
      change(doc.sheet.rows[0], undefined, 'values', field, 'Private caption'),
    ),
  )
  await advance(500)
  expect(imageSeries.save).toHaveBeenCalledTimes(1)
  expect(imageSeries.plan).toHaveBeenCalledTimes(2)
  await act(async () => ack())
  await advance()
  await advance(460)
  await advance()
  expect(
    vi.mocked(imageSeries.save).mock.calls.map(([p]) => p.revision),
  ).toEqual([1, 2])
  expect(doc.sheet.rows[0].values[field]).toBe('Private caption')
  expect(doc.synced).toBe(true)
  expect(imageSeries.plan).toHaveBeenCalledTimes(3)
  expect(
    JSON.stringify(
      client
        .getQueryCache()
        .getAll()
        .map((q) => q.queryKey),
    ),
  ).not.toContain('Private caption')
})
it('reuses checks on selection changes and offline undo never writes a stale copy', async () => {
  act(() => doc.update(toggle(doc.sheet.rows[1], 'story')))
  await advance(450)
  await advance()
  expect(imageSeries.plan).toHaveBeenCalledTimes(2)
  expect(doc.synced).toBe(true)
  await show(false)
  act(() => doc.patch({ ...doc.sheet, name: 'Local' }))
  await advance(600)
  act(() => doc.undo?.())
  await show()
  await advance(500)
  expect(doc.synced).toBe(true)
  expect(imageSeries.save).toHaveBeenCalledTimes(1)
})
it('retains a stale sheet for saving as a copy without retrying blindly', async () => {
  vi.mocked(imageSeries.save).mockRejectedValueOnce(
    new APIError(412, 'STALE', 'draft_changed'),
  )
  act(() => doc.patch({ ...doc.sheet, name: 'North' }))
  await advance(470)
  await advance()
  expect(doc.save.isError).toBe(true)
  act(() => doc.patch({ ...doc.sheet, name: 'South' }))
  await advance(1500)
  expect(doc.sheet.name).toEqual('South')
  expect(doc.synced).toBe(false)
  expect(imageSeries.save).toHaveBeenCalledTimes(1)
})
