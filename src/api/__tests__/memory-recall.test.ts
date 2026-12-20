import assert from 'node:assert/strict'
import test from 'node:test'
import { memoryAPI } from '../memory'
import { apiClient } from '../client'
import type { RequestConfig } from '../client-types'

for (const envelope of [false, true]) {
  test(`memory retrieval preserves filters, cancellation and ${envelope ? 'SDK' : 'unwrapped'} results`, async (t) => {
    const rows = [
      { message_id: 17, memory_id: 'memory/a', content: 'remembered fact' },
    ]
    const controller = new AbortController()
    const get = t.mock.method(
      apiClient,
      'get',
      async <T>(endpoint: string, config?: RequestConfig): Promise<T> => {
        const url = new URL(endpoint, 'https://fixture.invalid')
        assert.equal(url.pathname, '/messages/search')
        assert.deepEqual(url.searchParams.getAll('memory_id'), [
          'memory/a',
          'memory-b',
        ])
        assert.equal(url.searchParams.get('query'), 'a & b?')
        assert.equal(url.searchParams.get('similarity_threshold'), '0')
        assert.equal(url.searchParams.get('keywords_similarity_weight'), '0')
        assert.equal(url.searchParams.get('top_n'), '5')
        assert.equal(url.searchParams.get('agent_id'), 'agent/x')
        assert.equal(url.searchParams.get('session_id'), 'session:y')
        assert.equal(config?.signal, controller.signal)
        assert.ok(config?.baseURL?.endsWith('/api'))
        return (envelope ? { retcode: 0, data: rows } : rows) as T
      },
    )
    assert.deepEqual(
      await memoryAPI.message.search(
        {
          memory_id: ['memory/a', 'memory-b'],
          query: 'a & b?',
          similarity_threshold: 0,
          keywords_similarity_weight: 0,
          top_n: 5,
          agent_id: 'agent/x',
          session_id: 'session:y',
        },
        controller.signal,
      ),
      rows,
    )
    assert.equal(get.mock.callCount(), 1)
  })
}

test('recent messages are rows, preserve explicit false and empty filters and use the same scoped ID for read and update', async (t) => {
  const id = '9007199254740993'
  const history = [{ memory_id: 'bank', message_id: 17, content: 'remembered' }]
  const responses = [
    history,
    { content: 'remembered' },
    true,
    false,
    { message_list: [] },
  ]
  const calls: { url: URL; method: string; body: unknown }[] = []
  t.mock.method(
    globalThis,
    'fetch',
    async (input: string | URL | Request, init?: RequestInit) => {
      calls.push({
        url: new URL(String(input)),
        method: init?.method ?? 'GET',
        body: init?.body ? JSON.parse(String(init.body)) : null,
      })
      return new Response(
        JSON.stringify({ retcode: 0, data: responses.shift() }),
        { headers: { 'content-type': 'application/json' } },
      )
    },
  )
  const rows = await memoryAPI.message.list({
    memory_id: ['bank', 'bank2'],
    limit: 5,
    status: false,
    user_id: '',
  })
  assert.deepEqual(rows, history)
  assert.equal(calls[0].url.pathname, '/api/v1/messages')
  assert.deepEqual(calls[0].url.searchParams.getAll('memory_id'), [
    'bank',
    'bank2',
  ])
  assert.equal(calls[0].url.searchParams.get('status'), 'false')
  assert.equal(calls[0].url.searchParams.get('user_id'), '')
  assert.equal(calls[0].url.searchParams.get('limit'), '5')
  assert.equal(
    (await memoryAPI.message.getContent('bank/x', id)).content,
    'remembered',
  )
  assert.equal(
    calls[1].url.pathname,
    '/api/v1/messages/bank%2Fx:' + id + '/content',
  )
  await memoryAPI.message.updateState('bank/x', id, false)
  assert.equal(calls[2].method, 'PUT')
  assert.equal(calls[2].url.pathname, '/api/v1/messages/bank%2Fx:' + id)
  assert.deepEqual(calls[2].body, { status: false })
  await assert.rejects(memoryAPI.message.updateState('bank/x', id, true))
  await assert.rejects(memoryAPI.message.list({ memory_id: 'bank' }))
})

test('operation appends require one ready confirmation per distinct memory and reject incomplete writes', async (t) => {
  const command = {
    memory_id: ['a', 'b', 'a'],
    agent_id: 'actor',
    session_id: 's',
    user_input: 'question',
    agent_response: 'reply',
    operation_id: 'request',
  }
  const a = {
    memory_id: 'a',
    operation_id: 'request',
    status: 'ready',
    index_sync_status: 'ready',
    queue_state: 'not_required',
  }
  const b = { ...a, memory_id: 'b', queue_state: 'submitted' }
  let operations: unknown[] = [a, b]
  t.mock.method(
    globalThis,
    'fetch',
    async (input: string | URL | Request, init?: RequestInit) => {
      assert.equal(new URL(String(input)).pathname, '/api/v1/messages')
      assert.equal(init?.method, 'POST')
      assert.deepEqual(JSON.parse(init?.body as string), command)
      return Response.json({ retcode: 0, data: { operations } })
    },
  )
  const append = () => memoryAPI.message.add(command)
  assert.deepEqual(await append(), { operations: [a, b] })
  for (operations of [
    [a],
    [b, b],
    [a, { ...b, operation_id: 'other' }],
    [a, { ...b, queue_state: 'unknown' }],
  ])
    await assert.rejects(append(), /Unconfirmed memory append/)
})

test('bank edits only resolve for a confirmed update of the requested memory', async (t) => {
  const saved = { id: 'bank', name: 'Notes', description: 'New' }
  const responses = [
    { code: 102, data: false },
    { code: 0, data: false },
    { retcode: 0, data: { ...saved, id: 'other' } },
    { code: 0, data: saved },
  ]
  const put = t.mock.method(
    globalThis,
    'fetch',
    async () =>
      new Response(JSON.stringify(responses.shift()), {
        headers: { 'content-type': 'application/json' },
      }),
  )
  const update = () => memoryAPI.memory.update('bank', { description: 'New' })
  await assert.rejects(update())
  await assert.rejects(update(), { code: 'INVALID_MEMORY_UPDATE' })
  await assert.rejects(update(), { code: 'INVALID_MEMORY_UPDATE' })
  assert.deepEqual(await update(), saved)
  assert.equal(put.mock.callCount(), 4)
})

test('forget only succeeds on an explicit true response for the requested message', async (t) => {
  const responses = [
    { code: 102, data: false },
    { code: 0, data: false },
    { retcode: 0, data: true },
  ]
  t.mock.method(
    globalThis,
    'fetch',
    async (input: string | URL | Request, init?: RequestInit) => {
      assert.equal(init?.method, 'DELETE')
      assert.equal(
        new URL(String(input)).pathname,
        '/api/v1/messages/bank%2Fx:11',
      )
      return Response.json(responses.shift())
    },
  )
  const forget = () => memoryAPI.message.forget('bank/x', 11)
  await assert.rejects(forget())
  await assert.rejects(forget(), { code: 'INVALID_MEMORY_FORGET' })
  await forget()
})
