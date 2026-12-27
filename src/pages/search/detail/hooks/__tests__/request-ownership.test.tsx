import { act, useEffect } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { llmAPI } from '@/api/llm'
import { knowledgeAPI } from '@/api/knowledge'
import { conversationAPI } from '@/api/conversation'
import { useTranscript } from '@/lib/chat/transcript-store'
import { SearchExecutionPhase, type SearchApp } from '@/types/search'
import { resetSearchSessions } from '../search-session'
import { useSearchExecution } from '../useSearchExecution'

const app = (id: string): SearchApp => ({
  id,
  tenant_id: `tenant-${id}`,
  name: id,
  create_time: 0,
  update_time: 0,
  search_config: {
    kb_ids: [`kb-${id}`],
    similarity_threshold: 0.2,
    vector_similarity_weight: 0.3,
    top_k: 8,
    summary: false,
    related_search: true,
    use_rerank: false,
    use_kg: false,
  },
})
const empty = { total: 0, chunks: [], doc_aggs: [], labels: {} }
function deferred() {
  let resolve!: (value: typeof empty) => void
  let reject!: (error: Error) => void
  const promise = new Promise<typeof empty>((yes, no) => {
    resolve = yes
    reject = no
  })
  return { promise, resolve, reject }
}
let root: Root
let container: HTMLDivElement
let current: ReturnType<typeof useSearchExecution>
/** The rounds the interface has drawn. */
const turns = () => current.transcript.shown.getState().messages
function Surface({ value }: { value: SearchApp }) {
  const execution = useSearchExecution(value)
  useEffect(() => {
    current = execution
  }, [execution])
  return null
}
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.spyOn(conversationAPI, 'generateRelatedQuestions').mockResolvedValue([])
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})
afterEach(async () => {
  await act(async () => root.unmount())
  resetSearchSessions()
  container.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('stopping retrieval keeps the stopped result after a late response and skips follow-up work', async () => {
  const response = deferred()
  vi.spyOn(knowledgeAPI.retrievalTest, 'test').mockReturnValue(response.promise)
  await act(async () => root.render(<Surface value={app('A')} />))
  let pending!: Promise<void>
  await act(async () => {
    pending = current.search('Question')
  })
  await act(async () => current.stop())
  await act(async () => {
    response.resolve(empty)
    await pending
  })
  expect(current.phase).toBe(SearchExecutionPhase.STOPPED)
  expect(turns()[0].phase).toBe(SearchExecutionPhase.STOPPED)
  expect(turns()[0].isStreaming).toBe(false)
  expect(conversationAPI.generateRelatedQuestions).not.toHaveBeenCalled()
})

it('a late rejection from the previous app cannot reset the new app run', async () => {
  const old = deferred()
  const next = deferred()
  vi.spyOn(knowledgeAPI.retrievalTest, 'test')
    .mockReturnValueOnce(old.promise)
    .mockReturnValueOnce(next.promise)
  await act(async () => root.render(<Surface value={app('A')} />))
  let first!: Promise<void>
  await act(async () => {
    first = current.search('Old question')
  })
  await act(async () => root.render(<Surface value={app('B')} />))
  expect(turns()).toHaveLength(0)
  let second!: Promise<void>
  await act(async () => {
    second = current.search('New question')
  })
  await act(async () => {
    old.reject(new Error('private old failure'))
    await first
  })
  expect(current.phase).toBe(SearchExecutionPhase.RETRIEVING)
  expect(turns().map((turn) => turn.query)).toEqual(['New question'])
  await act(async () => {
    next.resolve(empty)
    await second
  })
  expect(current.phase).toBe(SearchExecutionPhase.COMPLETE)
  expect(JSON.stringify(turns())).not.toContain('private old failure')
})

it('another app renders with its own empty rounds at once, and the previous app’s late result goes to its own session', async () => {
  const old = deferred()
  vi.spyOn(knowledgeAPI.retrievalTest, 'test')
    .mockReturnValueOnce(old.promise)
    .mockResolvedValue(empty)
  /** The number of rounds each render of the surface saw, by app. */
  const seen: string[] = []
  function Rounds({ value }: { value: SearchApp }) {
    const execution = useSearchExecution(value)
    const count = useTranscript(
      execution.transcript,
      (state) => state.ids.length,
    )
    seen.push(`${value.id}:${count}`)
    useEffect(() => {
      current = execution
    }, [execution])
    return null
  }
  await act(async () => root.render(<Rounds value={app('A')} />))
  let first!: Promise<void>
  await act(async () => {
    first = current.search('Old question')
  })
  const previous = current.transcript
  expect(turns()).toHaveLength(1)
  seen.length = 0
  await act(async () => root.render(<Rounds value={app('B')} />))
  // No render of the new app saw the previous app's round.
  expect(seen.length).toBeGreaterThan(0)
  expect(seen.every((entry) => entry === 'B:0')).toBe(true)
  expect(current.transcript).not.toBe(previous)
  expect(current.phase).toBe(SearchExecutionPhase.IDLE)
  await act(async () => {
    old.resolve({ ...empty, total: 999 })
    await first
  })
  expect(turns()).toEqual([])
  // The reader finds the round finished on coming back to the first app.
  await act(async () => root.render(<Rounds value={app('A')} />))
  expect(current.transcript).toBe(previous)
  expect(turns()[0]).toMatchObject({ query: 'Old question', total: 999 })
  expect(current.phase).toBe(SearchExecutionPhase.COMPLETE)
})

it('clearing a pending run cannot repopulate results when retrieval later finishes', async () => {
  const response = deferred()
  vi.spyOn(knowledgeAPI.retrievalTest, 'test').mockReturnValue(response.promise)
  await act(async () => root.render(<Surface value={app('A')} />))
  let pending!: Promise<void>
  await act(async () => {
    pending = current.search('Question')
  })
  await act(async () => current.clear())
  await act(async () => {
    response.resolve(empty)
    await pending
  })
  expect(turns()).toEqual([])
  expect(current.phase).toBe(SearchExecutionPhase.IDLE)
  expect(conversationAPI.generateRelatedQuestions).not.toHaveBeenCalled()
})

it('Top is independent of candidate top_k, survives source changes and new rounds, and refines retrieval only', async () => {
  const docs = [
    { doc_id: 'doc-a', doc_name: 'A', count: 34 },
    { doc_id: 'doc-b', doc_name: 'B', count: 37 },
  ]
  const test = vi
    .spyOn(knowledgeAPI.retrievalTest, 'test')
    .mockResolvedValue({ ...empty, total: 71, doc_aggs: docs })
  await act(async () => root.render(<Surface value={app('A')} />))
  await act(async () => current.search('Question'))
  const id = turns()[0].id
  expect(test.mock.calls[0][0]).toMatchObject({
    page: 1,
    size: 10,
    top_k: 8,
    search_id: 'A',
  })
  expect(turns()[0].total).toBe(71)
  await act(async () => current.retrieval.refine(id, { size: 50 }))
  await act(async () => current.retrieval.refine(id, { docIds: ['doc-b'] }))
  expect(test.mock.calls.at(-1)?.[0]).toMatchObject({
    page: 1,
    size: 50,
    top_k: 8,
    doc_ids: ['doc-b'],
    search_id: 'A',
    question: 'Question',
  })
  expect(conversationAPI.generateRelatedQuestions).toHaveBeenCalledTimes(1)
  await act(async () => current.retrieval.refine(id, { docIds: null }))
  expect(test.mock.calls.at(-1)?.[0]).toMatchObject({ size: 50, doc_ids: null })
  const before = test.mock.calls.length
  await act(async () => current.retrieval.refine(id, { docIds: [] }))
  expect(test).toHaveBeenCalledTimes(before)
  expect(turns()[0].total).toBe(0)
  await act(async () => current.search('Next question'))
  expect(test.mock.calls.at(-1)?.[0]).toMatchObject({
    size: 50,
    doc_ids: null,
    top_k: 8,
  })
})

it('a late Top response cannot overwrite a newer source selection and failures retry the exact submitted request', async () => {
  const old = deferred()
  const test = vi
    .spyOn(knowledgeAPI.retrievalTest, 'test')
    .mockResolvedValueOnce(empty)
    .mockReturnValueOnce(old.promise)
    .mockResolvedValueOnce({ ...empty, total: 37 })
    .mockRejectedValueOnce(new Error('private credentials'))
    .mockResolvedValue(empty)
  await act(async () => root.render(<Surface value={app('A')} />))
  await act(async () => current.search('Question'))
  const id = turns()[0].id
  let pending!: Promise<void>
  await act(async () => {
    pending = current.retrieval.refine(id, { size: 20 })
  })
  const oldSignal = test.mock.calls[1][1]?.signal
  await act(async () => current.retrieval.refine(id, { docIds: ['chosen'] }))
  expect(oldSignal?.aborted).toBe(true)
  await act(async () => {
    old.resolve({ ...empty, total: 999 })
    await pending
  })
  expect(turns()[0].total).toBe(37)
  await act(async () => current.retrieval.refine(id, { size: 100 }))
  expect(current.retrieval.errors[id]).toBe(true)
  expect(JSON.stringify(turns())).not.toContain('private credentials')
  const failed = test.mock.calls.at(-1)?.[0]
  await act(async () => current.retrieval.refine(id, {}))
  expect(test.mock.calls.at(-1)?.[0]).toEqual(failed)
  expect(current.retrieval.errors[id]).toBe(false)
})

it('changing apps leaves a refinement to its own session, and clearing aborts it and resets its selected Top', async () => {
  const old = deferred()
  const test = vi
    .spyOn(knowledgeAPI.retrievalTest, 'test')
    .mockResolvedValueOnce(empty)
    .mockReturnValueOnce(old.promise)
    .mockResolvedValueOnce(empty)
    .mockReturnValueOnce(new Promise(() => {}))
  await act(async () => root.render(<Surface value={app('A')} />))
  await act(async () => current.search('Question'))
  const id = turns()[0].id
  let pending!: Promise<void>
  await act(async () => {
    pending = current.retrieval.refine(id, { size: 100 })
  })
  const signal = test.mock.calls[1][1]?.signal
  await act(async () => root.render(<Surface value={app('B')} />))
  expect(signal?.aborted).toBe(false)
  await act(async () => {
    old.resolve({ ...empty, total: 999 })
    await pending
  })
  expect(turns()).toEqual([])
  await act(async () => current.search('New question'))
  expect(test.mock.calls.at(-1)?.[0]).toMatchObject({
    size: 10,
    search_id: 'B',
  })
  await act(async () => root.render(<Surface value={app('A')} />))
  expect(turns()[0].total).toBe(999)
  expect(current.retrieval.sizes).toEqual({ [id]: 100 })
  await act(async () => void current.retrieval.refine(id, { size: 20 }))
  await act(async () => current.clear())
  expect(test.mock.calls.at(-1)?.[1]?.signal?.aborted).toBe(true)
  expect(current.retrieval.sizes).toEqual({})
})

it('recovers only the passages after an interrupted first retrieval and keeps every source available', async () => {
  const docs = [
    { doc_id: 'a', doc_name: 'A', count: 1 },
    { doc_id: 'b', doc_name: 'B', count: 1 },
  ]
  const test = vi
    .spyOn(knowledgeAPI.retrievalTest, 'test')
    .mockRejectedValueOnce(new Error('disconnected'))
    .mockResolvedValueOnce({ ...empty, doc_aggs: docs, total: 2 })
    .mockResolvedValueOnce({ ...empty, doc_aggs: docs.slice(0, 1), total: 1 })
  await act(async () => root.render(<Surface value={app('A')} />))
  await act(async () => current.search('Original'))
  const id = turns()[0].id
  expect(current.retrieval.sources[id]).toBeUndefined()
  await act(async () => current.retrieval.refine(id, {}))
  expect(test.mock.calls[1][0]).toEqual(test.mock.calls[0][0])
  expect(current.retrieval.sources[id]).toEqual(docs)
  await act(async () => current.retrieval.refine(id, { docIds: ['a'] }))
  expect(current.retrieval.sources[id]).toEqual(docs)
  expect(turns()[0].total).toBe(1)
  expect(conversationAPI.generateRelatedQuestions).not.toHaveBeenCalled()
})

it('starts retrieval immediately with the saved reranker and without fetching a model inventory', async () => {
  const value = app('rerank')
  value.search_config.use_rerank = true
  value.search_config.rerank_id = 'saved-reranker'
  const inventory = vi.spyOn(llmAPI, 'list').mockResolvedValue({})
  const retrieve = vi
    .spyOn(knowledgeAPI.retrievalTest, 'test')
    .mockResolvedValue(empty)
  await act(async () => root.render(<Surface value={value} />))
  await act(async () => current.search('Question'))
  expect(inventory).not.toHaveBeenCalled()
  expect(retrieve.mock.calls[0][0].rerank_id).toBe('saved-reranker')
  expect(turns()[0].rerankModelId).toBe('saved-reranker')
})

it('keeps the original source counts while filters race, fail or return no passages', async () => {
  const docs = [
    { doc_id: 'doc-a', doc_name: 'A', count: 25 },
    { doc_id: 'doc-b', doc_name: 'B', count: 8 },
    { doc_id: 'doc-c', doc_name: 'C', count: 4 },
  ]
  const old = deferred()
  const test = vi
    .spyOn(knowledgeAPI.retrievalTest, 'test')
    .mockResolvedValueOnce({ ...empty, total: 37, doc_aggs: docs })
    .mockReturnValueOnce(old.promise)
    .mockResolvedValueOnce({ ...empty, total: 8, doc_aggs: [docs[1]] })
    .mockRejectedValueOnce(new Error('unavailable'))
    .mockResolvedValue(empty)
  await act(async () => root.render(<Surface value={app('A')} />))
  await act(async () => current.search('Question'))
  const id = turns()[0].id
  let pending!: Promise<void>
  await act(async () => {
    pending = current.retrieval.refine(id, { docIds: ['doc-a'] })
  })
  expect(current.retrieval.sources[id]).toEqual(docs)
  expect(turns()[0].total).toBe(37)
  await act(async () => current.retrieval.refine(id, { docIds: ['doc-b'] }))
  expect(test.mock.calls[1][1]?.signal?.aborted).toBe(true)
  await act(async () => {
    old.resolve({ ...empty, total: 999 })
    await pending
  })
  expect(turns()[0].total).toBe(8)
  expect(current.retrieval.sources[id]).toEqual(docs)
  await act(async () => current.retrieval.refine(id, { docIds: ['doc-c'] }))
  expect(current.retrieval.errors[id]).toBe(true)
  expect(turns()[0].total).toBe(8)
  expect(current.retrieval.sources[id]).toEqual(docs)
  await act(async () => current.retrieval.refine(id, {}))
  expect(test.mock.calls[4][0]).toEqual(test.mock.calls[3][0])
  expect(turns()[0].total).toBe(0)
  expect(current.retrieval.sources[id]).toEqual(docs)
  await act(async () => current.search('Next question'))
  expect(test.mock.calls[5][0].doc_ids).toBeNull()
  expect(current.retrieval.sources[turns()[1].id]).toEqual([])
  expect(current.retrieval.sources[id]).toEqual(docs)
  expect(test).toHaveBeenCalledTimes(6)
})

it('starts a fresh question with all sources even while the previous selection is still loading', async () => {
  const docs = [
    { doc_id: 'doc-a', doc_name: 'Old A', count: 1 },
    { doc_id: 'doc-b', doc_name: 'Old B', count: 1 },
  ]
  const other = [{ doc_id: 'doc-new', doc_name: 'New', count: 1 }]
  const late = deferred()
  const test = vi
    .spyOn(knowledgeAPI.retrievalTest, 'test')
    .mockResolvedValueOnce({ ...empty, total: 2, doc_aggs: docs })
    .mockReturnValueOnce(late.promise)
    .mockResolvedValueOnce({ ...empty, total: 1, doc_aggs: other })
  await act(async () => root.render(<Surface value={app('A')} />))
  await act(async () => current.search('Old'))
  const id = turns()[0].id
  let pending!: Promise<void>
  await act(async () => {
    pending = current.retrieval.refine(id, { docIds: ['doc-b'], size: 50 })
  })
  await act(async () => current.search('   '))
  expect(test).toHaveBeenCalledTimes(2)
  expect(test.mock.calls[1][0]).toMatchObject({
    question: 'Old',
    doc_ids: ['doc-b'],
    size: 50,
  })
  await act(async () => current.search('New'))
  expect(test.mock.calls[2][0]).toMatchObject({
    question: 'New',
    doc_ids: null,
    size: 50,
    top_k: 8,
  })
  await act(async () => {
    late.resolve({ ...empty, total: 777 })
    await pending
  })
  expect(turns()[1].total).toBe(1)
  expect(current.retrieval.sources[id]).toEqual(docs)
  expect(current.retrieval.sources[turns()[1].id]).toEqual(other)
})
