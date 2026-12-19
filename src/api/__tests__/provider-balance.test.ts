import assert from 'node:assert/strict'
import test from 'node:test'
import { APIError } from '@/api/client'
import { modelProvidersAPI } from '@/api/llm-providers'

test('instance balance preserves zero, currency rows and distinct quota units without exposing extra fields', async (t) => {
  const summary = { balance: 0, currency: 'CNY' }
  let data: unknown = { ...summary, api_key: 'private' }
  t.mock.method(
    globalThis,
    'fetch',
    async (input: string | URL | Request, init?: RequestInit) => {
      const url = new URL(String(input))
      assert.equal(
        url.pathname,
        '/api/v1/providers/a%2Fb/instances/stable%20id/balance',
      )
      assert.equal(url.search, '')
      assert.equal(init?.method, 'GET')
      assert.equal(init?.cache, 'no-store')
      assert.equal(init?.body, undefined)
      return Response.json({ code: 0, message: 'success', data })
    },
  )
  const read = () => modelProvidersAPI.instanceBalance('a/b', 'stable id')
  assert.deepEqual(await read(), summary)
  for (data of [
    {
      ...summary,
      is_available: false,
      balance_infos: [
        { currency: 'CNY', total_balance: 0 },
        { currency: 'USD', total_balance: -0.012 },
      ],
    },
    { total_quota: 123456, total_used_quota: 0, request_count: 0 },
    { credit: 0 },
  ])
    assert.deepEqual(await read(), data)
  for (data of [
    null,
    {},
    { credit: '0' },
    { balance: 0 },
    { balance: 1, currency: 'private' },
    { ...summary, balance_infos: [] },
    { ...summary, balance_infos: [{ currency: 'USD' }] },
  ])
    await assert.rejects(read(), APIError)
})
