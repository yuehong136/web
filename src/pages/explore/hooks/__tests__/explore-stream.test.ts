import assert from 'node:assert/strict'
import test from 'node:test'
import { extractThinkContent } from '@/utils/think-utils'
import { parseResearchLog } from '@/lib/chat/parse-research-log'
import {
  consumeExploreResponse,
  consumeExploreStreamEvent,
  createExploreStreamState,
  type ExploreStreamState,
} from '@/pages/explore/hooks/explore-stream'

const encode = (event: unknown) => `data: ${JSON.stringify(event)}\n\n`
const response = (events: unknown[]) =>
  new Response(events.map(encode).join(''), {
    headers: { 'content-type': 'text/event-stream' },
  })
const run = async (events: unknown[]) => {
  const states: ExploreStreamState[] = []
  const state = await consumeExploreResponse(
    response(events),
    new AbortController().signal,
    (next) => states.push(next),
  )
  return { state, states }
}

test('Explore confirms completion only from a terminal frame, preserving body and references', async () => {
  const { state } = await run([
    {
      data: {
        answer: 'Partial answer',
        reference: { chunks: [{ id: 'chunk-1', content: 'Evidence' }] },
      },
    },
    { data: { answer: 'Final answer [ID:0]', final: true } },
    { data: true },
    { data: { answer: 'late answer' } },
    { retcode: 500, retmsg: 'private backend error', data: '' },
  ])
  assert.equal(state.phase, 'completed')
  assert.equal(state.answer.content, 'Final answer [ID:0]')
  assert.equal(state.references.length, 1)
})

test('Explore appends repeated application deltas and keeps citations separate from the answer', async () => {
  const chunks = [{ id: 'q', content: 'Source only' }]
  const { state } = await run([
    { code: 0, data: { answer: 'Twice', final: false } },
    { code: 0, data: { answer: 'Twice [ID:0]', final: false } },
    { code: 0, data: { answer: '', final: true, reference: { chunks } } },
    { code: 0, data: true },
  ])
  assert.equal(state.phase, 'completed')
  assert.equal(state.answer.content, 'TwiceTwice [ID:0]')
  assert.deepEqual(state.references, chunks)
})

test('Explore clears an obsolete citation on an explicitly empty final reference', async () => {
  const { state } = await run([
    {
      code: 0,
      data: {
        answer: 'Partial',
        reference: { chunks: [{ id: 'q', content: 'Old' }] },
      },
    },
    { code: 0, data: { answer: 'Final', final: true, reference: {} } },
    { code: 0, data: true },
  ])
  assert.equal(state.answer.content, 'Final')
  assert.deepEqual(state.references, [])
})

test('Explore renders only the new visible suffix of model-service string snapshots', async () => {
  const { state, states } = await run([
    { retcode: 0, data: '', start_to_think: true },
    { retcode: 0, data: 'Internal [ID:5]' },
    { retcode: 0, data: '', end_to_think: true },
    { retcode: 0, data: 'Internal [ID:5]Answer' },
    { retcode: 0, data: 'Internal [ID:5]Answer only' },
    { retcode: 0, data: true },
  ])
  for (const frame of states)
    assert.doesNotMatch(frame.answer.content, /Internal|ID:5/)
  assert.equal(state.answer.content, 'Answer only')
  assert.equal(state.answer.thinking, 'Internal [ID:5]')
  assert.deepEqual(state.references, [])
})

test('a final body without a terminal frame and an empty EOF both remain interrupted', async () => {
  const final = await run([{ data: { answer: 'Partial', final: true } }])
  assert.equal(final.state.phase, 'interrupted')
  assert.equal(final.state.answer.content, 'Partial')
  assert.equal((await run([])).state.phase, 'interrupted')
})

test('failure keeps partial body, hides backend details and wins over a later completion', async () => {
  const { state } = await run([
    { data: { answer: 'Received content' } },
    {
      retcode: 500,
      retmsg: 'sensitive provider message',
      data: { answer: '**ERROR**: secret' },
    },
    { data: true },
    { type: 'run.completed' },
  ])
  assert.equal(state.phase, 'failed')
  assert.equal(state.answer.content, 'Received content')
  assert.doesNotMatch(state.answer.content, /secret|sensitive/)
})

test('local stop during a pending read preserves partial content and cancels reception', async () => {
  let cancelled = false
  const owner = new AbortController()
  const stream = new Response(
    new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(
          new TextEncoder().encode(encode({ data: 'Partial' })),
        )
      },
      cancel() {
        cancelled = true
      },
    }),
  )
  const state = await consumeExploreResponse(stream, owner.signal, (next) => {
    if (next.answer.content) owner.abort()
  })
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(state.phase, 'locallyStopped')
  assert.equal(state.answer.content, 'Partial')
  assert.equal(cancelled, true)
})

test('read errors settle as failed while keeping already received content', async () => {
  let source!: ReadableStreamDefaultController<Uint8Array>
  const stream = new Response(
    new ReadableStream<Uint8Array>({
      start(controller) {
        source = controller
      },
    }),
  )
  const pending = consumeExploreResponse(
    stream,
    new AbortController().signal,
    (state) => {
      if (state.answer.content)
        source.error(new Error('sensitive network details'))
    },
  )
  source.enqueue(new TextEncoder().encode(encode({ data: 'Partial' })))
  const state = await pending
  assert.equal(state.phase, 'failed')
  assert.equal(state.answer.content, 'Partial')
})

test('cancellation acknowledgement is pending until the server confirms cancellation', async () => {
  let state = consumeExploreStreamEvent(createExploreStreamState(), {
    type: 'run.cancel_requested',
    run_id: 'run-1',
  })
  assert.equal(state.phase, 'cancelRequested')
  state = consumeExploreStreamEvent(state, {
    type: 'run.cancelled',
    run_id: 'run-1',
  })
  assert.equal(state.phase, 'serverCancelled')
  assert.equal(consumeExploreStreamEvent(state, { data: true }), state)
  assert.equal(
    (await run([{ type: 'run.cancel_requested' }])).state.phase,
    'interrupted',
  )
})

test('explicit server outcomes settle the message and ignore conflicting late terminal events', async () => {
  for (const [type, phase] of [
    ['run.completed', 'completed'],
    ['run.failed', 'failed'],
    ['run.interrupted', 'interrupted'],
    ['run.cancelled', 'serverCancelled'],
  ] as const) {
    const { state } = await run([
      { data: 'Partial' },
      { data: { type } },
      { data: true },
    ])
    assert.equal(state.phase, phase)
    assert.equal(state.answer.content, 'Partial')
  }
})

test('a lifecycle event from another bound run cannot settle this message', () => {
  const initial = consumeExploreStreamEvent(createExploreStreamState(), {
    type: 'run.cancel_requested',
    run_id: 'current',
  })
  assert.equal(
    consumeExploreStreamEvent(initial, {
      type: 'run.completed',
      run_id: 'old',
    }),
    initial,
  )
  assert.equal(
    consumeExploreStreamEvent(initial, {
      type: 'run.cancelled',
      run_id: 'current',
    }).phase,
    'serverCancelled',
  )
})

test('root lifecycle event types with a payload object remain authoritative', () => {
  const state = consumeExploreStreamEvent(createExploreStreamState(), {
    type: 'run.cancelled',
    run_id: 'current',
    data: { reason: 'cancelled' },
  })
  assert.equal(state.phase, 'serverCancelled')
  assert.equal(state.runId, 'current')
})

test('HTTP refusal cannot become an empty successful answer', async () => {
  const state = await consumeExploreResponse(
    new Response(
      JSON.stringify({
        code: 403,
        message: 'private backend details',
      }),
      {
        status: 403,
        headers: { 'content-type': 'application/json' },
      },
    ),
    new AbortController().signal,
    () => {},
  )
  assert.equal(state.phase, 'failed')
  assert.equal(state.answer.content, '')
})

test('research progress, answer and citations stay separate across a reference-only final frame', async () => {
  const progress = [
    '<retrieving>',
    '[Agentic RAG] Searching sources.<br/>',
    '[Formalizing the question] Choosing a search strategy.<br/>',
    '[Preliminary search] Looking for initial evidence.<br/>',
    '[Planner] Planning follow-up searches.<br/>',
    '[Orchestrator] Checking 1 search target (round 1).<br/>',
    '[Wiki lookup] Checking the compiled wiki.<br/>',
    '[Agentic research] Checking sources and coverage.<br/>',
    '[Composing the answer] Preparing an answer from the sources.<br/>',
    '</retrieving>',
  ]
  const chunks = [
    { id: 'retained', content: 'Source', document_id: 'doc', dataset_id: 'kb' },
  ]
  const deltas = progress.map((answer) => ({
    code: 0,
    data: { answer, final: false, reference: { chunks: [] } },
  }))
  const { state, states } = await run([
    ...deltas,
    {
      code: 0,
      data: {
        answer: 'Finding [ID:0].',
        final: false,
        reference: { chunks: [] },
      },
    },
    { code: 0, data: { answer: '', final: true, reference: { chunks } } },
    { code: 0, data: true },
  ])
  assert.equal(state.phase, 'completed')
  assert.deepEqual(state.references, chunks)
  const result = extractThinkContent(state.answer.content)
  assert.equal(result.mainContent, 'Finding [ID:0].')
  assert.equal(result.retrievalStatus, 'complete')
  assert.equal(result.thinkContent, '')
  assert.equal(result.retrievalMarkup, progress.join(''))
  assert.deepEqual(
    parseResearchLog(result.retrievalContent.replaceAll('<br/>', '\n')).steps,
    [
      { kind: 'sources' },
      { kind: 'activity', operation: 'route' },
      { kind: 'activity', operation: 'preliminary' },
      { kind: 'plan' },
      { kind: 'targets', count: 1, round: 1 },
      { kind: 'activity', operation: 'wiki' },
      { kind: 'check' },
      { kind: 'activity', operation: 'ready' },
    ],
  )
  assert.ok(
    states.some(
      (entry) =>
        extractThinkContent(entry.answer.content).retrievalStatus ===
        'thinking',
    ),
  )
  const failed = await run([
    ...deltas,
    {
      code: 500,
      message: 'Research request failed.',
      data: { answer: '**ERROR**: Research request failed.', reference: [] },
    },
  ])
  assert.equal(failed.state.phase, 'failed')
  assert.deepEqual(failed.state.references, [])
  assert.ok(!failed.state.answer.content.includes('**ERROR**'))
})
