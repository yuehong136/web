import assert from 'node:assert/strict'
import test from 'node:test'
import { apiClient, APIError } from '../client'
import { knowledgeAPI } from '../knowledge'

const { byIds } = knowledgeAPI.knowledgeBase
const ids = Array.from({ length: 205 }, (_, i) =>
  (i + 10).toString(16).padStart(32, '0'),
)
const item = (id: string) => ({
  id,
  name: 'Project ' + id.slice(-4),
  chunk_method: 'general',
  embedding_model: 'vector',
  chunk_count: 2,
})

test('selected names use bounded repeated ids on the REST endpoint and preserve the caller order', async (t) => {
  const seen: string[][] = []
  t.mock.method(globalThis, 'fetch', async (input: RequestInfo | URL) => {
    const url = new URL(String(input))
    const part = url.searchParams.getAll('ids')
    assert.equal(url.pathname, '/api/v1/datasets')
    assert.deepEqual([...new Set(url.searchParams.keys())].sort(), [
      'desc',
      'ids',
      'orderby',
      'page',
      'page_size',
    ])
    assert.equal(url.searchParams.get('page'), '1')
    assert.equal(Number(url.searchParams.get('page_size')), part.length)
    seen.push(part)
    return Response.json({
      code: 0,
      total_datasets: part.length,
      data: part.map(item).reverse(),
    })
  })
  assert.deepEqual(await byIds([]), [])
  const result = await byIds([
    ...ids,
    ids[0].toUpperCase(),
    '00000000-0000-0000-0000-00000000000A',
  ])
  assert.deepEqual(
    seen.map((group) => group.length),
    [100, 100, 5],
  )
  assert.deepEqual(seen.flat(), ids)
  assert.deepEqual(
    result.map((row) => row.id),
    ids,
  )
  assert.equal(result[0].embd_id, 'vector')
  assert.equal(result[0].parser_id, 'general')
})

test('a missing, unexpected, duplicate or malformed row cannot stand in for a selected id', async (t) => {
  const cases = [
    { data: [item(ids[0])], total: 1 },
    { data: [item(ids[0]), item(ids[2])], total: 2 },
    { data: [item(ids[0]), item(ids[0])], total: 2 },
    { data: [item(ids[0]), item(ids[1])], total: 3 },
    { data: [item(ids[0]), item(ids[1])] },
    { data: null, total: 2 },
  ]
  t.mock.method(apiClient, 'get', async () => cases.shift())
  for (let n = cases.length; n > 0; n--) {
    await assert.rejects(() => byIds(ids.slice(0, 2)), APIError)
  }
  assert.equal(cases.length, 0)
})

test('no stale result or extra page after cancellation or owner rotation', async (t) => {
  let calls = 0
  const controller = new AbortController()
  t.mock.method(apiClient, 'get', async () => {
    calls++
    if (calls === 1) controller.abort()
    else apiClient.setAuthToken('second-owner')
    return { data: ids.slice(0, 100).map(item), total: 100 }
  })
  try {
    await assert.rejects(() => byIds(ids, controller.signal), {
      name: 'AbortError',
    })
    await assert.rejects(() => byIds(ids), { name: 'AbortError' })
    assert.equal(calls, 2)
  } finally {
    apiClient.setAuthToken(null)
  }
})

test('invalid or denied selections fail before any unfiltered or per-id fallback', async (t) => {
  let calls = 0
  t.mock.method(apiClient, 'get', async () => {
    calls++
    throw new APIError(403, '109', 'access denied')
  })
  await assert.rejects(() => byIds([' ']), APIError)
  await assert.rejects(() => byIds(['a,b']), APIError)
  await assert.rejects(
    () => knowledgeAPI.knowledgeBase.list({ ids: [] }),
    APIError,
  )
  await assert.rejects(
    () => byIds(ids),
    (error) => error instanceof APIError && error.code === '109',
  )
  assert.equal(calls, 1)
})

test('dataset totals cannot be inferred from a different envelope or a retired success code', async (t) => {
  const data = [item(ids[0])]
  const invalid = [
    { code: 0, data, total: 1 },
    { retcode: 0, data, total_datasets: 1 },
  ]
  t.mock.method(globalThis, 'fetch', async () => Response.json(invalid.shift()))
  for (let i = 0; i < 2; i++)
    await assert.rejects(() => byIds([ids[0]]), APIError)
  assert.equal(invalid.length, 0)
})
