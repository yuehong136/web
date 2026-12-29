import assert from 'node:assert/strict'
import test from 'node:test'
import { APIError } from '../client'
import { compilationAPI as api } from '../knowledge-compilation'

const child = {
  type: 'doc',
  name: 'Notes',
  doc_id: 'notes',
  description: 'Spring',
  doc_count: 1,
  has_children: false,
}
const group = {
  type: 'cluster',
  name: 'Fruit & flowers',
  parent_kwd: 'root',
  description: 'Food',
  doc_count: 8,
  has_children: true,
}
test('outline uses keyword searches, child URLs and stable identities only', async (t) => {
  const calls: URL[] = []
  let data: unknown = { items: [child], total: 0 }
  t.mock.method(globalThis, 'fetch', async (input: string) => {
    calls.push(new URL(input))
    return Response.json({ code: 0, data })
  })
  const orphan = await api.navigation('kb')
  assert.equal(orphan.total, 0)
  assert.equal(orphan.items.length, 1)
  data = {
    items: [
      group,
      {
        ...child,
        parent_kwd: group.name,
        matched: true,
        match_kind: 'both',
        matched_chapters: ['Spring'],
      },
    ],
    total: 1,
  }
  assert.equal((await api.navigation('kb', '  Spring + a ')).items.length, 2)
  data = { items: [{ ...child, parent_kwd: group.name }], total: 1 }
  await api.navigationChildren('kb', group.name, ' Spring ')
  assert.deepEqual(
    calls.map((url) => [url.pathname, Object.fromEntries(url.searchParams)]),
    [
      ['/api/v1/datasets/kb/navigation', {}],
      ['/api/v1/datasets/kb/navigation', { keywords: 'Spring + a' }],
      [
        '/api/v1/datasets/kb/navigation/Fruit%20%26%20flowers/children',
        { keywords: 'Spring' },
      ],
    ],
  )
  for (const value of ['..', '.', '', 'a/b'])
    await assert.rejects(api.navigationChildren('kb', value), APIError)
  assert.equal(calls.length, 3)
})
test('rejects retired snapshots, unsafe identity, cycles, mismatched totals and missing paths', async (t) => {
  let body: unknown
  t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ code: 0, data: body }),
  )
  for (body of [
    { clusters: [], documents: [] },
    { items: [group], total: 2 },
    { items: [child, child], total: 0 },
    { items: [{ ...child, doc_id: '..' }], total: 0 },
    { items: [child], total: 0, revision: 'stale' },
  ]) {
    await assert.rejects(api.navigation('kb'), APIError)
  }
  body = { items: [child], total: 1 }
  await assert.rejects(
    api.navigationChildren('kb', group.name + '/x'),
    APIError,
  )
  body = { items: [{ ...child, parent_kwd: 'other' }], total: 1 }
  await assert.rejects(api.navigationChildren('kb', group.name), APIError)
  const hit = {
    ...child,
    parent_kwd: group.name,
    matched: true,
    match_kind: 'doc',
  }
  for (body of [
    { items: [hit], total: 1 },
    { items: [group, { ...hit, match_kind: 'chapter' }], total: 1 },
    {
      items: [
        { ...group, parent_kwd: 'loop' },
        { ...group, name: 'loop', parent_kwd: group.name },
        hit,
      ],
      total: 1,
    },
  ])
    await assert.rejects(api.navigation('kb', 'spring'), APIError)
})
