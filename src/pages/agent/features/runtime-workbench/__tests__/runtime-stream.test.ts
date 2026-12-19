import assert from 'node:assert/strict'
import { getEventListeners } from 'node:events'
import test from 'node:test'
import { consumeRuntimeRun } from '../runtime-stream'
import { AgentRuntimeStatus } from '../types'

const headers = { 'Content-Type': 'text/event-stream' }
const encode = (frame: unknown) =>
  new TextEncoder().encode(`data: ${JSON.stringify(frame)}\n\n`)
const isActive = () => true

for (const [event, expected] of [
  ['message', AgentRuntimeStatus.INTERRUPTED],
  ['message_end', AgentRuntimeStatus.SUCCESS],
  ['workflow_finished', AgentRuntimeStatus.SUCCESS],
  ['user_inputs', AgentRuntimeStatus.WAITING_INPUT],
] as const) {
  test(`a broken connection after ${event} respects the last confirmed state`, async () => {
    let source!: ReadableStreamDefaultController<Uint8Array>
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        source = controller
        source.enqueue(encode({ event, data: {} }))
      },
    })
    const { signal } = new AbortController()
    const result = await consumeRuntimeRun(new Response(stream, { headers }), {
      isActive,
      signal,
      onEvent() {
        source.error(new Error('connection lost'))
        return false
      },
    })
    assert.equal(result, expected)
    assert.equal(getEventListeners(signal, 'abort').length, 0)
  })
}

test('a new run learns its session once and ignores a foreign terminal', async () => {
  const stream = new ReadableStream<Uint8Array>({
    start(source) {
      source.enqueue(encode({ event: 'message', session_id: 'A' }))
      source.enqueue(
        encode({ event: 'message_end', data: { session_id: 'B' } }),
      )
      source.close()
    },
  })
  const received: string[] = []
  const result = await consumeRuntimeRun(new Response(stream, { headers }), {
    isActive,
    onEvent(event) {
      received.push(event.event)
      return false
    },
  })
  assert.equal(result, AgentRuntimeStatus.INTERRUPTED)
  assert.deepEqual(received, ['message'])
})

test('only a cancellation belonging to this run can stop it', async () => {
  const message = 'Task has been canceled'
  const stream = new ReadableStream<Uint8Array>({
    start(source) {
      source.enqueue(encode({ event: 'message', data: { content: message } }))
      source.enqueue(
        encode({ event: 'error', session_id: 'other', code: 100, message }),
      )
      source.enqueue(
        encode({
          event: 'workflow_finished',
          data: { outputs: { content: message } },
        }),
      )
      source.close()
    },
  })
  const received: string[] = []
  const result = await consumeRuntimeRun(new Response(stream, { headers }), {
    isActive,
    sessionId: 'current',
    onEvent(event) {
      received.push(event.event)
      return false
    },
  })
  assert.equal(result, AgentRuntimeStatus.SUCCESS)
  assert.deepEqual(received, ['message', 'workflow_finished'])
})

test('a failure mentioning cancellation is still a failure', async () => {
  const failure = {
    event: 'error',
    code: 100,
    message: 'Task has been canceled elsewhere',
    data: { error: 'Task has been canceled elsewhere' },
  }
  const result = await consumeRuntimeRun(
    new Response(encode(failure), { headers }),
    {
      isActive,
      onEvent(event) {
        assert.equal(event.errorMessage, failure.message)
        return true
      },
    },
  )
  assert.equal(result, AgentRuntimeStatus.ERROR)
})

test('a failure closes the reader without aborting the request owner or consuming late text', async () => {
  const { signal } = new AbortController()
  const stream = new ReadableStream<Uint8Array>({
    start(source) {
      source.enqueue(encode({ event: 'error', code: 100 }))
      source.enqueue(encode({ event: 'message', data: { content: 'late' } }))
    },
  })
  const received: string[] = []
  const result = await consumeRuntimeRun(new Response(stream, { headers }), {
    isActive,
    signal,
    onEvent(event) {
      received.push(event.event)
      return event.event === 'error'
    },
  })
  assert.equal(result, AgentRuntimeStatus.ERROR)
  assert.deepEqual(received, ['error'])
  assert.equal(signal.aborted, false)
  assert.equal(getEventListeners(signal, 'abort').length, 0)
})

test('a handler failure propagates even after partial text and removes the listener', async () => {
  const { signal } = new AbortController()
  const response = new Response(
    'data: {"event":"message"}\n\ndata: {"event":"message_end"}\n\n',
    { headers },
  )
  await assert.rejects(
    consumeRuntimeRun(response, {
      isActive,
      signal,
      onEvent(event) {
        if (event.event === 'message_end') throw new Error('handler')
        return false
      },
    }),
    /handler/,
  )
  assert.equal(getEventListeners(signal, 'abort').length, 0)
})

test('empty success envelopes stay silent while a blank business failure still ends the run', async () => {
  for (const [code, expected] of [
    [0, AgentRuntimeStatus.SUCCESS],
    [102, AgentRuntimeStatus.ERROR],
  ] as const) {
    const frames = [
      { message: '' },
      { code: 0, message: '' },
      { event: 'message', data: { content: 'ok' } },
      { code, retmsg: '   ', message: '' },
      { event: 'message_end' },
    ]
    const response = new Response(
      frames.map((frame) => `data: ${JSON.stringify(frame)}\n\n`).join(''),
      { headers },
    )
    const events: string[] = []
    const outcome = await consumeRuntimeRun(response, {
      isActive,
      onEvent(event) {
        events.push(event.errorMessage || event.event)
        return !!event.errorMessage
      },
    })
    assert.equal(outcome, expected)
    assert.deepEqual(events, ['message', code ? 'Run failed' : 'message_end'])
  }
})

test('waiting_for_user accepts an encoded form and survives a later DONE in the same session', async () => {
  const form = {
    inputs: {
      n: { type: 'number', value: 0 },
      ok: { type: 'boolean', value: false },
    },
    tips: 'Confirm',
    session_id: 'A',
  }
  const events = [
    { event: 'waiting_for_user', message_id: 'm', data: JSON.stringify(form) },
    { event: 'workflow_finished', data: {} },
  ]
  const response = new Response(
    events.map((frame) => 'data: ' + JSON.stringify(frame) + '\n\n').join('') +
      'data: [DONE]\n\n',
    { headers },
  )
  const status = await consumeRuntimeRun(response, {
    isActive,
    sessionId: 'A',
    onEvent(event) {
      if (event.messageId === 'm') {
        assert.equal(event.event, 'user_inputs')
        assert.equal(event.logEvent?.event, 'user_inputs')
        assert.deepEqual(event.data, form)
        assert.equal(event.sessionId, 'A')
      }
      return false
    },
  })
  assert.equal(status, AgentRuntimeStatus.WAITING_INPUT)
})
test('an invalid wait frame cannot mark a run ready for input', async () => {
  const response = new Response(
    encode({ event: 'waiting_for_user', data: 'broken' }),
    { headers },
  )
  const status = await consumeRuntimeRun(response, {
    isActive,
    onEvent(event) {
      assert.equal(event.event, 'error')
      assert.equal(event.errorMessage, 'Invalid input form')
      return true
    },
  })
  assert.equal(status, AgentRuntimeStatus.ERROR)
})

test('an empty turn delivers session identity without inventing progress or hiding interruptions', async () => {
  for (const done of [true, false]) {
    const frames = [
      { session_id: 42, data: {} },
      { session_id: '   ', data: {} },
      { session_id: 'first', data: {} },
      { session_id: 'other', event: 'message', data: { content: 'foreign' } },
    ]
    const response = new Response(
      frames.map((frame) => 'data:' + JSON.stringify(frame) + '\n\n').join('') +
        (done ? 'data:[DONE]\n\n' : ''),
      { headers },
    )
    const sessions: string[] = []
    const result = await consumeRuntimeRun(response, {
      isActive,
      onEvent(event) {
        assert.equal(event.event, '')
        assert.equal(event.logEvent, undefined)
        if (event.sessionId) sessions.push(event.sessionId)
        return false
      },
    })
    assert.deepEqual(sessions, ['first'])
    assert.equal(
      result,
      done ? AgentRuntimeStatus.SUCCESS : AgentRuntimeStatus.INTERRUPTED,
    )
  }
})
