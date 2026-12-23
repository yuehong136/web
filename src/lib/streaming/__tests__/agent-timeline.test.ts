import test from 'node:test'
import assert from 'node:assert/strict'
import {
  consumeAgentTimelineEvent,
  createInitialAgentTimelineState,
} from '../agent-timeline'
import {
  normalizeAgentSSEPayload,
  createTimelineNodesFromToolCalls,
} from '../agent-timeline-events'
import type { AgentStreamEvent, AgentTimelineState } from '../agent-timeline'

const consume = (events: AgentStreamEvent[]) => {
  return events.reduce<AgentTimelineState>(
    (state, event) => consumeAgentTimelineEvent(state, event),
    createInitialAgentTimelineState(),
  )
}

test('keeps multi-round reasoning and tool events in order', () => {
  const state = consume([
    { kind: 'think_start' },
    { kind: 'text', content: 'reasoning 1' },
    { kind: 'think_end' },
    {
      kind: 'tool_call',
      toolName: 'search',
      arguments: { query: 'agent timeline' },
      callId: 'call_1',
    },
    {
      kind: 'tool_result',
      toolName: 'search',
      result: 'found docs',
      callId: 'call_1',
      success: true,
    },
    { kind: 'think_start' },
    { kind: 'text', content: 'reasoning 2' },
    { kind: 'think_end' },
    { kind: 'text', content: 'final answer' },
  ])

  assert.deepEqual(
    state.nodes.map((node) => node.kind),
    ['tool', 'reasoning'],
  )
  assert.equal(
    (state.nodes[0].content as Record<string, unknown>).reasoning,
    'reasoning 1',
  )
  assert.equal(state.nodes[0].status, 'success')
  assert.equal(state.nodes[1].content, 'reasoning 2')
  assert.equal(state.answer, 'final answer')
})

test('tool call closes active reasoning and stores it inside the tool node', () => {
  const state = consume([
    { kind: 'think_start' },
    { kind: 'text', content: 'need to lookup trains' },
    {
      kind: 'tool_call',
      toolName: 'query_trains',
      arguments: { from: 'Nanjing South', to: 'Hangzhou East' },
      callId: 'call_1',
    },
    { kind: 'text', content: 'normal answer text' },
  ])

  assert.equal(state.nodes.length, 1)
  assert.equal(state.nodes[0].kind, 'tool')
  assert.equal(
    (state.nodes[0].content as Record<string, unknown>).reasoning,
    'need to lookup trains',
  )
  assert.equal(state.inReasoning, false)
  assert.equal(state.answer, 'normal answer text')
})

test('splits stray think tags into separate reasoning blocks', () => {
  const state = consume([
    { kind: 'text', content: '<think>first <think>second</think>answer' },
  ])

  assert.deepEqual(
    state.nodes.map((node) => node.kind),
    ['reasoning', 'reasoning'],
  )
  assert.equal(state.nodes[0].content, 'first ')
  assert.equal(state.nodes[0].status, 'success')
  assert.equal(state.nodes[1].content, 'second')
  assert.equal(state.answer, 'answer')
})

test('merges tool result into matching call id', () => {
  const state = consume([
    {
      kind: 'tool_call',
      toolName: 'lookup',
      arguments: { id: 1 },
      callId: 'call_1',
    },
    {
      kind: 'tool_result',
      toolName: 'lookup',
      result: { ok: true },
      callId: 'call_1',
      success: true,
    },
  ])

  assert.equal(state.nodes.length, 1)
  assert.equal(state.nodes[0].status, 'success')
  assert.deepEqual((state.nodes[0].content as Record<string, unknown>).result, {
    ok: true,
  })
})

test('keeps tool call loading when result is missing', () => {
  const state = consume([
    {
      kind: 'tool_call',
      toolName: 'lookup',
      arguments: { id: 1 },
      callId: 'call_1',
    },
    { kind: 'tool_end', totalCalls: 1 },
  ])

  assert.equal(state.nodes[0].status, 'loading')
})

test('complete closes an active reasoning block', () => {
  const state = consume([
    { kind: 'think_start' },
    { kind: 'text', content: 'still thinking' },
    { kind: 'complete' },
  ])

  assert.equal(state.nodes[0].status, 'success')
  assert.equal(state.inReasoning, false)
  assert.equal(state.final, true)
})

test('complete recovers answer text trapped in trailing reasoning', () => {
  const state = consume([
    { kind: 'think_start' },
    { kind: 'text', content: 'reasoning details\n\nfinal answer' },
    { kind: 'complete' },
  ])

  assert.equal(state.nodes[0].content, 'reasoning details')
  assert.equal(state.answer, 'final answer')
})

test('normalizes wrapped structured SSE payloads', () => {
  const events = normalizeAgentSSEPayload({
    retcode: 0,
    retmsg: '',
    data: {
      type: 'tool_call',
      content: {
        tool_name: 'search',
        arguments: { query: 'x' },
        call_id: 'call_1',
      },
    },
  })

  assert.deepEqual(events, [
    {
      kind: 'tool_call',
      toolName: 'search',
      arguments: { query: 'x' },
      callId: 'call_1',
    },
  ])
})

test('terminal events are idempotent and late frames cannot turn failure into success', () => {
  const completed = consume([
    { kind: 'text', content: 'answer' },
    { kind: 'complete' },
  ])
  assert.equal(
    consumeAgentTimelineEvent(completed, { kind: 'complete' }),
    completed,
  )
  assert.equal(
    consumeAgentTimelineEvent(completed, {
      kind: 'error',
      message: 'late error',
    }),
    completed,
  )
  const failed = consume([
    { kind: 'text', content: 'partial' },
    { kind: 'error', message: 'failed' },
  ])
  assert.equal(consumeAgentTimelineEvent(failed, { kind: 'complete' }), failed)
  assert.equal(
    consumeAgentTimelineEvent(failed, { kind: 'text', content: 'late' }),
    failed,
  )
})

test('run completion does not invent a missing tool analysis or tool result event', () => {
  const state = consume([
    { kind: 'tool_start' },
    { kind: 'tool_call', toolName: 'lookup', arguments: {}, callId: 'call-1' },
    {
      kind: 'tool_result',
      toolName: 'lookup',
      result: undefined,
      callId: 'call-1',
    },
    { kind: 'complete' },
  ])
  assert.equal(
    state.nodes.find((node) => node.id === 'tool-analysis')?.status,
    'loading',
  )
  assert.equal(
    state.nodes.find((node) => node.id === 'call-1')?.status,
    'loading',
  )
  assert.deepEqual(
    normalizeAgentSSEPayload({ type: 'complete', content: false }),
    [],
  )
})

test('replayed tool calls/results do not duplicate or reverse a confirmed zero result', () => {
  const called = consume([
    { kind: 'tool_call', toolName: 'lookup', arguments: {}, callId: 'call-1' },
  ])
  const done = consumeAgentTimelineEvent(called, {
    kind: 'tool_result',
    toolName: 'lookup',
    callId: 'call-1',
    result: 0,
    success: true,
  })
  assert.equal(
    consumeAgentTimelineEvent(done, {
      kind: 'tool_call',
      toolName: 'lookup',
      callId: 'call-1',
      arguments: {},
    }),
    done,
  )
  assert.equal(
    consumeAgentTimelineEvent(done, {
      kind: 'tool_result',
      toolName: 'lookup',
      callId: 'call-1',
      result: 'error',
      success: false,
    }),
    done,
  )
  assert.equal((done.nodes[0].content as Record<string, unknown>).result, 0)
})

test('an explicit unknown call id cannot complete a different pending tool with the same name', () => {
  const pending = consume([
    { kind: 'tool_call', toolName: 'lookup', callId: 'known', arguments: {} },
  ])
  const observed = consumeAgentTimelineEvent(pending, {
    kind: 'tool_result',
    toolName: 'lookup',
    callId: 'other',
    result: undefined,
    error: 'tool failed',
  })
  assert.equal(observed.nodes[0].metadata?.callId, 'known')
  assert.equal(observed.nodes[0].status, 'loading')
  assert.equal(observed.nodes[1].metadata?.callId, 'other')
  assert.equal(observed.nodes[1].status, 'error')
})

test('parallel calls keep their own terminal outcome even on duplicate, reversed and anonymous frames', () => {
  const start = (callId: string): AgentStreamEvent => ({
    kind: 'tool_call',
    toolName: 'lookup',
    callId,
    arguments: {},
  })
  const result = (
    callId?: string,
  ): Extract<AgentStreamEvent, { kind: 'tool_result' }> => ({
    kind: 'tool_result',
    toolName: 'lookup',
    callId,
    result: 0,
    success: true,
  })
  const pending = consume([start('one'), start('two')])
  assert.equal(consumeAgentTimelineEvent(pending, result()), pending)
  const state = consume([
    start('one'),
    start('two'),
    result('two'),
    start('two'),
    { ...result('one'), result: 'private', success: false, error: 'private' },
    result('one'),
  ])
  assert.deepEqual(
    state.nodes.map((n) => [
      n.metadata?.callId,
      n.status,
      (n.content as Record<string, unknown>).result,
    ]),
    [
      ['one', 'error', undefined],
      ['two', 'success', 0],
    ],
  )
  assert.doesNotMatch(JSON.stringify(state), /private/)
  assert.equal(consume([start('only'), result()]).nodes[0].status, 'success')
})

test('protects tool arguments and hidden results before building live or legacy history', () => {
  const data = { nested: [{ api_key: 'sensitive-marker' }] }
  for (const result of [
    'Bearer sensitive-marker',
    'answer\n(meta: trace=sensitive-marker)',
    data,
    'sensitive-marker'.repeat(200),
  ]) {
    const events = ['tool_call', 'tool_result'].flatMap((type) =>
      normalizeAgentSSEPayload({
        data: {
          type,
          content: {
            tool_name: 'lookup',
            arguments: data,
            result,
            success: true,
            call_id: 'original',
          },
        },
      }),
    )
    const state = consume(events)
    const legacy = createTimelineNodesFromToolCalls([
      { id: 'old', name: 'lookup', arguments: data, result, status: 'success' },
    ])
    assert.equal(state.nodes[0].status, 'success')
    assert.equal(legacy[0].status, 'success')
    assert.doesNotMatch(JSON.stringify([state, legacy]), /sensitive-marker/)
  }
  const legacy = createTimelineNodesFromToolCalls([
    { name: 'lookup', status: 'error', result: 'private exception' },
  ])
  assert.doesNotMatch(JSON.stringify(legacy), /private exception/)
})

test('a repeated tool summary cannot reopen a settled analysis or overwrite the outcome', () => {
  const state = consume([
    { kind: 'tool_start' },
    { kind: 'tool_end', totalCalls: 1 },
  ])
  assert.equal(consumeAgentTimelineEvent(state, { kind: 'tool_start' }), state)
  assert.equal(
    consumeAgentTimelineEvent(state, { kind: 'tool_end', totalCalls: 2 }),
    state,
  )
})

test('only explicit analysis completion settles a direct MCP answer without a tool call', () => {
  const start = normalizeAgentSSEPayload({
    data: { type: 'tool_start', content: 'Analyzing' },
  })
  const text = normalizeAgentSSEPayload({
    data: { type: 'text', content: 'direct' },
  })
  const end = normalizeAgentSSEPayload({
    data: { type: 'tool_end', content: { total_calls: 0 } },
  })
  const done = normalizeAgentSSEPayload({ data: true })
  const failure = normalizeAgentSSEPayload({
    retcode: 500,
    data: { type: 'error', content: { error: 'failed' } },
  })
  for (const tail of [
    [],
    failure,
    [...text, ...done],
    [...text, ...end, ...done],
  ]) {
    const state = consume([...start, ...tail])
    const completed = tail.includes(end[0])
    assert.equal(
      state.nodes.find((n) => n.id === 'tool-analysis')?.status,
      completed ? 'success' : 'loading',
    )
    assert.equal(
      state.nodes.some((n) => n.kind === 'tool'),
      false,
    )
    if (completed) assert.equal(state.answer, 'direct')
  }
})
