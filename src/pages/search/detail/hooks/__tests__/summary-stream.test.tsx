import { act, useEffect } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { knowledgeAPI } from '@/api/knowledge'
import i18n, { setProductLanguage } from '@/locales/i18n'
import { SearchExecutionPhase, type SearchApp } from '@/types/search'
import { resetSearchSessions } from '../search-session'
import { useSearchExecution } from '../useSearchExecution'

const app: SearchApp = {
  id: 'search-1',
  name: 'Search',
  tenant_id: 'tenant-1',
  create_time: 0,
  update_time: 0,
  search_config: {
    kb_ids: ['kb-1'],
    similarity_threshold: 0.2,
    vector_similarity_weight: 0.3,
    top_k: 8,
    summary: true,
    related_search: false,
    use_rerank: false,
    use_kg: false,
  },
}
let execution: ReturnType<typeof useSearchExecution>
let root: Root
let container: HTMLDivElement
let frames: unknown[]
/** The rounds the interface has drawn; a streamed write may still wait for a frame. */
const drawn = () => execution.transcript.shown.getState().messages
/** The latest rounds, drawn or not. */
const kept = () => execution.transcript.getMessages()

function Surface() {
  const current = useSearchExecution(app)
  useEffect(() => {
    execution = current
  }, [current])
  return null
}

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  await setProductLanguage('zh-CN')
  vi.spyOn(knowledgeAPI.retrievalTest, 'test').mockResolvedValue({
    total: 0,
    chunks: [],
    doc_aggs: [],
    labels: {},
  })
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async () =>
        new Response(
          frames.map((frame) => `data: ${JSON.stringify(frame)}\n\n`).join(''),
          { headers: { 'content-type': 'text/event-stream' } },
        ),
    ),
  )
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  await act(async () => root.render(<Surface />))
})

afterEach(async () => {
  await act(async () => root.unmount())
  resetSearchSessions()
  container.remove()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('keeps the summary generated before an error frame and shows a fixed notice', async () => {
  frames = [
    { retcode: 0, data: { answer: '摘要前半', reference: {} } },
    {
      retcode: 500,
      retmsg: 'private backend failure',
      data: { answer: '**ERROR**: private backend failure', reference: [] },
    },
    { retcode: 0, data: true },
  ]

  await act(async () => execution.search('Question?'))

  // Drawn without waiting for a frame: the end of a stream is shown at once.
  const [turn] = drawn()
  expect(execution.phase).toBe(SearchExecutionPhase.ERROR)
  expect(turn.summary).toBe('摘要前半')
  expect(turn.errorMessage).toBe(i18n.t('chat.stream.interrupted'))
  expect(JSON.stringify(turn)).not.toContain('private backend failure')
})

it('shows the final summary with inserted citations once', async () => {
  frames = [
    { retcode: 0, data: { answer: 'Pandas 是', reference: {}, final: false } },
    {
      retcode: 0,
      data: { answer: '数据分析库。', reference: {}, final: false },
    },
    {
      retcode: 0,
      data: {
        answer: 'Pandas 是数据分析库 ##0$$。',
        reference: {
          chunks: [
            {
              id: 'summary-image',
              content: 'Chart',
              doc_type: 'image',
              document_id: 'doc-summary',
              dataset_id: 'kb-1',
              image_id: 'kb-1-summary.png',
            },
          ],
        },
        final: true,
      },
    },
    { retcode: 0, data: true },
  ]

  vi.mocked(knowledgeAPI.retrievalTest.test).mockResolvedValueOnce({
    total: 1,
    chunks: [
      {
        chunk_id: 'different-ranked-hit',
        doc_id: 'doc-other',
        kb_id: 'kb-1',
        docnm_kwd: 'Other chart',
        text: 'Other chart',
        similarity: 1,
        term_similarity: 1,
        vector_similarity: 1,
      },
    ],
    doc_aggs: [],
    labels: {},
  })
  await act(async () => execution.search('Question?'))

  const [turn] = drawn()
  expect(turn.chunks[0].chunk_id).toBe('different-ranked-hit')
  expect(turn.summaryReferences[0]).toMatchObject({
    id: 'summary-image',
    image_id: 'kb-1-summary.png',
  })
  expect(execution.phase).toBe(SearchExecutionPhase.COMPLETE)
  expect(turn.summary).toBe('Pandas 是数据分析库 ##0$$。')
  expect(turn.errorMessage).toBeUndefined()
})

/** A summary stream whose frames the test sends one by one. */
function openStream() {
  const encoder = new TextEncoder()
  let controller!: ReadableStreamDefaultController<Uint8Array>
  const body = new ReadableStream<Uint8Array>({
    start(value) {
      controller = value
    },
  })
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async () =>
        new Response(body, {
          headers: { 'content-type': 'text/event-stream' },
        }),
    ),
  )
  return {
    send: (frame: unknown) =>
      controller.enqueue(encoder.encode(`data: ${JSON.stringify(frame)}\n\n`)),
    close: () => controller.close(),
    fail: (name = 'Error') =>
      controller.error(new DOMException('private transport details', name)),
  }
}

/** Lets the reader of the stream take what was sent, without any timer. */
const delivered = () => new Promise<void>((resolve) => setImmediate(resolve))

it('keeps repeated REST summary deltas and then replaces the text with the final cited answer', async () => {
  const stream = openStream()
  let pending!: Promise<void>
  await act(async () => {
    pending = execution.search('Question?')
    await delivered()
    stream.send({ code: 0, data: { answer: 'Echo', final: false } })
    stream.send({ code: 0, data: { answer: 'Echo!', final: false } })
    await delivered()
  })
  expect(kept()[0].summary).toBe('EchoEcho!')
  const reference = { chunks: [{ id: 'one', content: 'Citation only' }] }
  await act(async () => {
    stream.send({
      code: 0,
      data: { answer: 'EchoEcho! [ID:0]', reference, final: true },
    })
    stream.send({ code: 0, data: true })
    stream.close()
    await pending
  })
  expect(drawn()[0].summary).toBe('EchoEcho! [ID:0]')
  expect(drawn()[0].summaryReferences).toEqual(reference.chunks)
  expect(execution.phase).toBe(SearchExecutionPhase.COMPLETE)
})

it('keeps a streamed chunk at once, draws it with the next frame or the timer, and draws the end of the stream at once', async () => {
  // Frames and the fallback timer run only when the test says so.
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  let waiting: (FrameRequestCallback | null)[] = []
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) =>
    waiting.push(callback),
  )
  vi.stubGlobal('cancelAnimationFrame', (id: number) => {
    waiting[id - 1] = null
  })
  const runFrame = () => {
    const callbacks = waiting
    waiting = []
    callbacks.forEach((callback) => callback?.(0))
  }
  const stream = openStream()

  let search!: Promise<void>
  await act(async () => {
    search = execution.search('Question?')
    await delivered()
  })
  // A new round is drawn at once.
  expect(drawn()).toHaveLength(1)
  expect(drawn()[0]).toMatchObject({ summary: '', isStreaming: true })
  const ids = execution.transcript.shown.getState().ids

  await act(async () => {
    stream.send({ retcode: 0, data: { answer: 'Part', reference: {} } })
    await delivered()
  })
  expect(kept()[0].summary).toBe('Part')
  expect(kept()[0].phase).toBe(SearchExecutionPhase.SUMMARIZING)
  // No frame has passed: the interface still has what it drew last.
  expect(drawn()[0].summary).toBe('')
  await act(async () => runFrame())
  expect(drawn()[0].summary).toBe('Part')

  // Two chunks inside one frame are drawn once, with that frame.
  const shown = vi.fn()
  const unsubscribe = execution.transcript.shown.subscribe(shown)
  await act(async () => {
    stream.send({ retcode: 0, data: { answer: ' two', reference: {} } })
    stream.send({ retcode: 0, data: { answer: ' three', reference: {} } })
    await delivered()
  })
  expect(kept()[0].summary).toBe('Part two three')
  expect(shown).not.toHaveBeenCalled()
  await act(async () => runFrame())
  expect(shown).toHaveBeenCalledOnce()
  expect(drawn()[0].summary).toBe('Part two three')

  // A hidden tab gets no frame: the timer draws the text instead.
  await act(async () => {
    stream.send({ retcode: 0, data: { answer: ' four', reference: {} } })
    await delivered()
  })
  expect(drawn()[0].summary).toBe('Part two three')
  await act(async () => vi.advanceTimersByTime(120))
  expect(drawn()[0].summary).toBe('Part two three four')
  unsubscribe()

  await act(async () => {
    stream.send({
      retcode: 0,
      data: { answer: 'The whole summary.', reference: {}, final: true },
    })
    stream.send({ retcode: 0, data: true })
    stream.close()
    await search
  })
  // The outcome needs no frame.
  expect(drawn()[0]).toMatchObject({
    summary: 'The whole summary.',
    isStreaming: false,
    phase: SearchExecutionPhase.COMPLETE,
  })
  expect(execution.phase).toBe(SearchExecutionPhase.COMPLETE)
  // One round all along: the list of rounds had nothing to render.
  expect(execution.transcript.shown.getState().ids).toBe(ids)
})

it('stopping draws the streamed text that was still waiting for a frame', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  vi.stubGlobal('requestAnimationFrame', () => 1)
  vi.stubGlobal('cancelAnimationFrame', () => undefined)
  const stream = openStream()

  let search!: Promise<void>
  await act(async () => {
    search = execution.search('Question?')
    await delivered()
  })
  await act(async () => {
    stream.send({ retcode: 0, data: { answer: 'Partial', reference: {} } })
    await delivered()
  })
  expect(drawn()[0].summary).toBe('')

  await act(async () => {
    execution.stop()
    await search
  })
  expect(drawn()[0]).toMatchObject({
    summary: 'Partial',
    isStreaming: false,
    phase: SearchExecutionPhase.STOPPED,
  })
  expect(execution.phase).toBe(SearchExecutionPhase.STOPPED)
})

it.each([
  { final: true, answer: 'Answer with citations [ID:0]' },
  { final: false, answer: 'Unfinished answer' },
  { final: false, answer: '' },
])(
  'never treats EOF after $answer (final = $final) as completion',
  async ({ final, answer }) => {
    frames = [{ code: 0, data: { answer, final } }]
    await act(async () => execution.search('Question?'))
    expect(drawn()[0]).toMatchObject({
      summary: answer,
      phase: SearchExecutionPhase.ERROR,
      isStreaming: false,
      errorMessageKey: 'chat.stream.interrupted',
    })
  },
)

it.each(['Error', 'AbortError'])(
  'preserves visible text when the reader rejects with %s and keeps transport details private',
  async (name) => {
    const stream = openStream()
    let search!: Promise<void>
    await act(async () => {
      search = execution.search('Question?')
      stream.send({ code: 0, data: { answer: 'Visible reply' } })
      await delivered()
      stream.fail(name)
      await search
    })
    expect(drawn()[0]).toMatchObject({
      summary: 'Visible reply',
      errorMessageKey: 'chat.stream.interrupted',
    })
    expect(JSON.stringify(drawn())).not.toContain('private transport details')
  },
)
