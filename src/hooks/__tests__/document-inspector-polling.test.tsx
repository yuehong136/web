import { act, useEffect } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useDocumentInspector } from '@/pages/knowledge/documents/hooks/use-document-inspector'
import type { Document } from '@/types/api'
import { documentKeys, useDocumentsByIds } from '../use-document-request'

const listByIds = vi.hoisted(() => vi.fn())
vi.mock('@/api/knowledge', () => ({
  knowledgeAPI: { document: { listByIds } },
}))

const doc = (id: string, run = '1', kb_id = 'base', progress_msg = 'Working') =>
  ({ id, kb_id, run, progress_msg, update_time: 1 }) as Document

let client: QueryClient
let root: Root
let state: ReturnType<typeof useDocumentInspector>

function Panel({ rows }: { rows: Document[] }) {
  const inspector = useDocumentInspector('base', rows)
  useEffect(() => {
    state = inspector
  }, [inspector])
  return null
}

function Source({
  enabled,
  ids,
  base,
}: {
  enabled: boolean
  ids: string[]
  base: string
}) {
  useDocumentsByIds(base, ids, { enabled })
  return null
}

const render = (rows: Document[] = []) =>
  act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <Panel rows={rows} />
      </QueryClientProvider>,
    ),
  )

async function tick(ms = 1) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
}

beforeEach(() => {
  Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true)
  vi.useFakeTimers()
  listByIds.mockReset()
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  root = createRoot(document.createElement('div'))
})

afterEach(async () => {
  await act(async () => root.unmount())
  client.clear()
  vi.useRealTimers()
})

it('leaves wiki source labels cached without polling and requires enabled IDs in a dataset', async () => {
  const source = (enabled: boolean, ids: string[], base = 'base') =>
    act(async () =>
      root.render(
        <QueryClientProvider client={client}>
          <Source enabled={enabled} ids={ids} base={base} />
        </QueryClientProvider>,
      ),
    )
  listByIds.mockResolvedValue([doc('a')])
  await source(false, ['a'])
  await source(true, [])
  await source(true, ['a'], '')
  expect(listByIds).not.toHaveBeenCalled()
  await source(true, ['a'])
  await tick(20000)
  await source(false, ['a'])
  await source(true, ['a'])
  expect(listByIds).toHaveBeenCalledExactlyOnceWith('base', ['a'])
})

it.each(['2', '3', '4'])(
  'refreshes a warm inspector immediately and stops polling at status %s',
  async (status) => {
    client.setQueryData(documentKeys.byIds('base', ['a']), {
      docs: [doc('a', '3')],
      total: 1,
    })
    listByIds
      .mockResolvedValueOnce([doc('a')])
      .mockResolvedValue([doc('a', status, 'base', 'Final')])
    await render([doc('a')])
    expect(listByIds).not.toHaveBeenCalled()
    await act(async () => state.openDocument(doc('a')))
    await tick()
    expect(state.document?.run).toBe('1')
    expect(listByIds).toHaveBeenCalledExactlyOnceWith('base', ['a'])
    await render([doc('another')])
    await tick(4999)
    expect(listByIds).toHaveBeenCalledTimes(2)
    await tick()
    expect(state.document?.progress_msg).toBe('Final')
    expect(state.document?.run).toBe(status)
    await tick(15000)
    expect(listByIds).toHaveBeenCalledTimes(2)
    await act(async () => state.close())
    await act(async () => state.openDocument(doc('a')))
    await tick()
    expect(listByIds).toHaveBeenCalledTimes(3)
  },
)

it('recovers from transient lookup failures and ignores late, foreign and deleted results', async () => {
  const pending = Promise.withResolvers<Document[]>()
  listByIds
    .mockReturnValueOnce(pending.promise)
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce([doc('x'), doc('b', '4', 'foreign')])
    .mockResolvedValue([doc('b', '1', 'base', 'Resumed')])
  await render()
  await act(async () => state.openDocument(doc('a')))
  await act(async () => state.openDocument(doc('b')))
  await tick()
  pending.resolve([doc('a', '3')])
  await tick(5000)
  expect(state.document).toMatchObject({
    id: 'b',
    kb_id: 'base',
    run: '1',
    progress_msg: 'Working',
  })
  await tick(5000)
  expect(state.document?.progress_msg).toBe('Resumed')
  await act(async () => state.closeIfShowing(['b']))
  await tick(15000)
  expect(state.document).toBeNull()
  expect(listByIds).toHaveBeenCalledTimes(4)
})
