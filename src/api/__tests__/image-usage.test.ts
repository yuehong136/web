import assert from 'node:assert/strict'
import test from 'node:test'
import { fetchImageUsage } from '@/api/image-usage'
import { APIError } from '@/api/client'

test('loads the personal image totals and preserves unknown costs', async (t) => {
  const totals = {
    requests: 1,
    successful: 1,
    generated_images: 2,
    unknown_costs: 1,
    cost_usd: null,
  }
  const data = {
    days: 7,
    scope: 'mine',
    can_view_tenant: false,
    totals,
    groups: 1,
    items: [
      {
        ...totals,
        source: 'chat',
        operation: 'edit',
        provider: 'OpenAI',
        model_name: 'image-model',
        agent_id: null,
        agent_name: null,
      },
    ],
  }
  const calls: URL[] = []
  t.mock.method(globalThis, 'fetch', async (input: string | URL | Request) => {
    calls.push(new URL(String(input)))
    return new Response(JSON.stringify({ code: 0, message: 'success', data }), {
      headers: { 'content-type': 'application/json' },
    })
  })
  const result = await fetchImageUsage({ days: 7, scope: 'mine' })
  assert.deepEqual(result, data)
  assert.equal(calls[0].pathname, '/api/v1/image-usage')
  assert.deepEqual(Object.fromEntries(calls[0].searchParams), {
    days: '7',
    scope: 'mine',
  })
  const estimate = {
    requests: 1,
    cost_usd: null,
    cost_cny: 0.44,
    input_cny: 0.05,
    output_cny: 0.39,
  }
  Object.assign(data.totals, { estimate })
  Object.assign(data.items[0], { estimate, provider: 'VolcEngine' })
  assert.deepEqual(await fetchImageUsage({ days: 7, scope: 'mine' }), data)
  estimate.requests = 2
  await assert.rejects(fetchImageUsage({ days: 7, scope: 'mine' }), APIError)
  estimate.requests = 1
  await assert.rejects(fetchImageUsage({ days: 7, scope: 'tenant' }), APIError)
  data.scope = 'tenant'
  await assert.rejects(fetchImageUsage({ days: 7, scope: 'tenant' }), APIError)
})
