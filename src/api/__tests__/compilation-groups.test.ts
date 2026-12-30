import assert from 'node:assert/strict'
import test from 'node:test'
import { APIError } from '../client'
import { compilationAPI } from '../knowledge-compilation'

const groups = Array.from({ length: 205 }, (_, index) => ({
  id: 'group-' + index,
  name: 'Template ' + index,
  scope: 'file',
  templates: [],
}))

test('template selectors include every saved group in server order', async (t) => {
  const pages: number[] = []
  t.mock.method(globalThis, 'fetch', async (input: string) => {
    const url = new URL(input)
    assert.equal(url.pathname, '/api/v1/compilation-template-groups')
    assert.equal(url.searchParams.get('page_size'), '100')
    const page = Number(url.searchParams.get('page'))
    pages.push(page)
    return Response.json({
      code: 0,
      data: {
        groups: groups.slice((page - 1) * 100, page * 100),
        total: groups.length,
      },
    })
  })
  assert.deepEqual(await compilationAPI.groups(), { groups, total: 205 })
  assert.deepEqual(pages, [1, 2, 3])
})

for (const problem of ['failure', 'duplicate', 'short', 'abort'] as const) {
  test('group selectors reject an incomplete list on ' + problem, async (t) => {
    const controller = new AbortController()
    let requests = 0
    t.mock.method(globalThis, 'fetch', async (input: string) => {
      const url = new URL(input)
      requests++
      assert.equal(url.searchParams.get('page'), String(requests))
      if (problem === 'abort') controller.abort()
      if (requests === 2 && problem === 'failure')
        return Response.json({ code: 102, message: 'List failed', data: false })
      return Response.json({
        code: 0,
        data: {
          groups: groups.slice(0, problem === 'short' ? 5 : 100),
          total: 205,
        },
      })
    })
    await assert.rejects(
      compilationAPI.groups({ signal: controller.signal }),
      problem === 'abort' ? { name: 'AbortError' } : APIError,
    )
    assert.equal(requests, problem === 'short' || problem === 'abort' ? 1 : 2)
  })
}

test('wiki create and edit send a single normalized mode and keep writing guidance', async (t) => {
  const requests: string[] = []
  const config = { instruction: 'Explain', example: 'Outline' }
  t.mock.method(
    globalThis,
    'fetch',
    async (input: string, init: RequestInit) => {
      requests.push(String(init.method) + ' ' + new URL(input).pathname)
      const body = JSON.parse(String(init.body))
      return Response.json({
        code: 0,
        data: { ...body, id: 'g', scope: 'dataset' },
      })
    },
  )
  for (const [raw, expected] of [
    [undefined, 'entity'],
    [null, 'entity'],
    ['  ', 'entity'],
    [' TOPIC ', 'topic'],
    ['entity', 'entity'],
  ] as const) {
    const result = await compilationAPI.saveGroup({
      ...(raw !== undefined ? { id: 'g' } : {}),
      name: 'Atlas',
      templates: [
        { kind: 'wiki', name: 'Guide', config: { ...config, mode: raw } },
      ],
    })
    assert.deepEqual(result.templates[0].config, { ...config, mode: expected })
  }
  assert.deepEqual(requests, [
    'POST /api/v1/compilation-template-groups',
    ...Array(4).fill('PUT /api/v1/compilation-template-groups/g'),
  ])
})

test('wiki saves reject retired and invalid mode fields without making a request', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => {
    throw new Error('unexpected request')
  })
  for (const config of [
    { plan: false },
    { mode: 'topic', plan: true },
    { mode: 'pages' },
    { mode: true },
    { mode: 1 },
  ]) {
    await assert.rejects(
      compilationAPI.saveGroup({
        name: 'A',
        templates: [{ kind: 'wiki', config }],
      }),
      APIError,
    )
  }
  assert.equal(fetch.mock.callCount(), 0)
})
