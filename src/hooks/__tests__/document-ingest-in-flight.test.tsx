import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, expect, it, vi } from 'vitest'
import { apiClient } from '@/api/client'
import { knowledgeAPI } from '@/api/knowledge'
import { useRunDocument, documentKeys } from '../use-document-request'

Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true)
const cleanup: Array<() => Promise<void>> = []
afterEach(async () => {
  for (const unmount of cleanup.splice(0)) await unmount()
  vi.restoreAllMocks()
})
async function mount() {
  const client = new QueryClient()
  const root = createRoot(document.createElement('div'))
  const values: ReturnType<typeof useRunDocument>[] = []
  function Harness() {
    values[0] = useRunDocument('a')
    values[1] = useRunDocument('a')
    values[2] = useRunDocument('b')
    return null
  }
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <Harness />
      </QueryClientProvider>,
    ),
  )
  cleanup.push(async () => {
    await act(async () => root.unmount())
    client.clear()
  })
  return { values, client }
}
const parse = { docIds: ['y', 'x', 'y'], run: 1 as const }

it('coalesces equivalent submissions across hooks and invalidates once while retaining per-caller order', async () => {
  const { values, client } = await mount()
  const invalidate = vi.spyOn(client, 'invalidateQueries')
  const send = vi
    .spyOn(knowledgeAPI.document, 'parse')
    .mockResolvedValue(undefined)
  await act(async () => {
    const results = await Promise.all([
      values[0].runDocument(parse),
      values[1].runDocument({ ...parse, docIds: ['x', 'y'] }),
    ])
    expect(results.map((r) => r.docIds)).toEqual([
      ['y', 'x'],
      ['x', 'y'],
    ])
  })
  expect(send.mock.calls).toEqual([['a', ['y', 'x']]])
  expect(
    invalidate.mock.calls.filter(
      ([filter]) =>
        JSON.stringify(filter?.queryKey) ===
        JSON.stringify(documentKeys.datasetLists('a')),
    ),
  ).toHaveLength(1)
  await act(async () => {
    await values[1].runDocument(parse)
  })
  expect(send).toHaveBeenCalledTimes(2)
})

it('distinguishes client, dataset, documents, route, run and each reparse option', async () => {
  const {
    values: [a, b, other],
  } = await mount()
  const {
    values: [remote],
  } = await mount()
  const send = vi
    .spyOn(knowledgeAPI.document, 'parse')
    .mockResolvedValue(undefined)
  const stop = vi
    .spyOn(knowledgeAPI.document, 'stop')
    .mockResolvedValue(undefined)
  const ingest = vi
    .spyOn(knowledgeAPI.document, 'ingest')
    .mockResolvedValue(undefined)
  await act(async () => {
    await Promise.all([
      a.runDocument(parse),
      other.runDocument(parse),
      remote.runDocument(parse),
      b.runDocument({ ...parse, docIds: ['y'] }),
      a.runDocument({ ...parse, run: 2 }),
      b.runDocument({ ...parse, run: 2 }),
      a.runDocument({ ...parse, run: 0 }),
      ...[
        [false, false],
        [false, true],
        [true, false],
        [true, true],
        [true, true],
      ].map(([deleteChunks, applyMetadataSettings]) =>
        b.runDocument({
          ...parse,
          reparseOptions: { deleteChunks, applyMetadataSettings },
        }),
      ),
    ])
  })
  expect(send).toHaveBeenCalledTimes(4)
  expect(stop).toHaveBeenCalledTimes(1)
  expect(ingest).toHaveBeenCalledTimes(5)
})

it('rejects every waiting caller on failure and sends a retry', async () => {
  const {
    values: [a, b],
  } = await mount()
  const failure = new Error('partial')
  const send = vi
    .spyOn(knowledgeAPI.document, 'parse')
    .mockRejectedValueOnce(failure)
    .mockResolvedValue(undefined)
  await act(async () => {
    expect(
      await Promise.allSettled([a.runDocument(parse), b.runDocument(parse)]),
    ).toEqual([
      { status: 'rejected', reason: failure },
      { status: 'rejected', reason: failure },
    ])
    await b.runDocument(parse)
  })
  expect(send).toHaveBeenCalledTimes(2)
})

it('does not share across owners or let late cleanup remove a newer send', async () => {
  const {
    values: [a, b],
  } = await mount()
  let owner = 0
  vi.spyOn(apiClient, 'captureOwner').mockImplementation(() => {
    const current = owner
    return () => current === owner
  })
  let resolveFirst!: () => void
  let resolveSecond!: () => void
  const first = new Promise<void>((resolve) => {
    resolveFirst = resolve
  })
  const second = new Promise<void>((resolve) => {
    resolveSecond = resolve
  })
  const send = vi
    .spyOn(knowledgeAPI.document, 'parse')
    .mockReturnValueOnce(first)
    .mockReturnValueOnce(second)
  await act(async () => {
    const stale = a.runDocument(parse)
    await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(1))
    owner++
    const current = b.runDocument(parse)
    await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(2))
    resolveFirst()
    await stale
    const duplicate = a.runDocument(parse)
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(send).toHaveBeenCalledTimes(2)
    resolveSecond()
    await Promise.all([current, duplicate])
  })
})
