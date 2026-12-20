import assert from 'node:assert/strict'
import test from 'node:test'
import { agentAPI } from '../agent'

test('pipeline picker requests the ingestion catalogue and propagates errors', async (t) => {
  const items = [
    {
      name: 'Parser',
      category: 'ingestion',
      inputs: {},
      outputs: { output: 'file' },
    },
  ]
  let ok = true
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    assert.equal(new URL(url).pathname, '/api/v1/components')
    assert.equal(new URL(url).search, '?category=ingestion')
    assert.equal(init.method, 'GET')
    return ok
      ? Response.json({ code: 0, data: items })
      : Response.json({ code: 109, message: 'denied' }, { status: 403 })
  })
  assert.deepEqual(await agentAPI.listIngestionComponents(), items)
  ok = false
  await assert.rejects(agentAPI.listIngestionComponents(), /denied/)
})
