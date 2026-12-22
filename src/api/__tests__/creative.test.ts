import assert from 'node:assert/strict'
import test from 'node:test'
import { creative } from '@/api/creative'
import type { Edit } from '@/api/creative-document'
import { APIError } from '@/api/client'

const pid = '4'.repeat(32)
const bid = 'b'.repeat(32)
const base = 'c'.repeat(32)
const proof = 'a'.repeat(64)
const key = 'd'.repeat(32)
const edit: Edit = {
  label: 'sample',
  document: {
    schema_version: 'studio/1',
    format: 'wide',
    board: { format: 'wide', color: '#111111', layers: [] },
    shots: [],
    clips: [],
    audio: [],
  },
}
const reply = (data: unknown) =>
  new Response(JSON.stringify({ code: 0, message: '', data }), {
    headers: { 'Content-Type': 'application/json' },
  })
const plan = {
  base,
  proof,
  dispatches: 0,
  impact: {
    placements: [],
    board: false,
    shots: false,
    duration: 0,
    previous_duration: 0,
  },
}

test('Studio binds one explicit save to the exact preview and revision, never dispatches previews', async (t) => {
  const sequence = [
    reply(plan),
    reply({
      id: 'f'.repeat(32),
      parent_id: base,
      branch_id: bid,
      number: 2,
      created_at: 'now',
      ...edit,
    }),
  ]
  const requests: { path: string; headers: Headers; body: unknown }[] = []
  t.mock.method(
    globalThis,
    'fetch',
    async (url: string, config: RequestInit) => {
      requests.push({
        path: new URL(url).pathname,
        headers: new Headers(config.headers),
        body: JSON.parse(String(config.body)),
      })
      return sequence.shift()
    },
  )
  const result = await creative.preview(pid, bid, base, edit)
  assert.deepEqual(result, plan)
  await creative.commit(pid, bid, base, edit, result.proof, key)
  assert.equal(requests.length, 2)
  const root = '/api/v1/creative/projects/' + pid + '/branches/' + bid
  assert.equal(requests[0].path, root + '/preview')
  assert.equal(requests[1].path, root + '/commits')
  assert.deepEqual(requests[1].body, { ...edit, proof })
  assert.equal(requests[0].headers.get('idempotency-key'), null)
  assert.equal(requests[1].headers.get('idempotency-key'), key)
  for (const item of requests)
    assert.equal(item.headers.get('if-match'), '"' + base + '"')
})

test('Studio rejects unknown document fields, stale previews, unsafe routes and disguised media', async (t) => {
  const sequence = [
    reply({ ...plan, base: bid }),
    reply({ ...plan, dispatches: 1 }),
    new Response('not a poster', {
      headers: { 'Content-Type': 'text/html', 'Content-Length': '12' },
    }),
  ]
  const mock = t.mock.method(globalThis, 'fetch', async () => sequence.shift())
  await assert.rejects(creative.open('../other'), APIError)
  const future = { ...edit, document: { ...edit.document, unknown: true } }
  await assert.rejects(creative.preview(pid, bid, base, future), APIError)
  assert.equal(mock.mock.callCount(), 0)
  await assert.rejects(creative.preview(pid, bid, base, edit), { status: 412 })
  await assert.rejects(creative.preview(pid, bid, base, edit), APIError)
  await assert.rejects(creative.content(pid, key, 'poster'), APIError)
  assert.equal(mock.mock.callCount(), 3)
})

test('Studio library lists compact named branches and keeps creation pinned to Main', async (t) => {
  const project = { id: pid, title: 'Example', updated_at: 'now' }
  const main = {
    id: bid,
    head: 2,
    head_label: 'Star · 80%',
    title: 'Main',
    updated_at: 'now',
    frames: 72,
    clips: 1,
    layers: 2,
    cover_id: key,
    board_preview: { revision_id: base, frozen_id: null },
  }
  const item = {
    ...project,
    branches: [{ ...main, id: base, title: 'Alt', cover_id: null }, main],
  }
  const sequence = [
    reply({ items: [item] }),
    reply({ ...project, branch_id: bid }),
    reply({ items: [{ ...item, branches: [] }] }),
  ]
  t.mock.method(globalThis, 'fetch', async () => sequence.shift())
  assert.deepEqual(await creative.projects(), [item])
  assert.equal((await creative.create('Example', 'wide', key)).branch_id, bid)
  await assert.rejects(creative.projects(), /invalid_document/)
})

test('Windward copies an authenticated, indexed original and rejects any substitute', async (t) => {
  const still = {
    id: bid,
    name: 'Sail',
    digest: proof,
    size: 470905,
    kind: 'image',
    created_at: 'now',
    properties: { width: 1536, height: 864, frames: 0, sound: false },
    variants: ['proxy', 'poster', 'original'],
    origin: { kind: 'sample', index: 0 },
  }
  const requests: string[] = []
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    requests.push(new URL(url).pathname)
    assert.equal(init.method, 'POST')
    assert.equal(new Headers(init.headers).get('idempotency-key'), key)
    assert.deepEqual(JSON.parse(String(init.body)), { index: 0, name: 'Sail' })
    return reply(
      requests.length === 1
        ? still
        : { ...still, origin: { kind: 'sample', index: 1 } },
    )
  })
  await assert.rejects(creative.practice(pid, -1, 'Sail', key), APIError)
  assert.deepEqual(await creative.practice(pid, 0, 'Sail', key), still)
  await assert.rejects(creative.practice(pid, 0, 'Sail', key), APIError)
  assert.deepEqual(
    requests,
    Array(2).fill('/api/v1/creative/projects/' + pid + '/samples/windward'),
  )
})

test('board posters use a revision, must be bounded private WebP, and honor cancellation', async (t) => {
  const requests: string[] = []
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    requests.push(new URL(url).pathname)
    return new Response('data', {
      headers: {
        'Content-Type': requests.length === 1 ? 'image/png' : 'image/webp',
        'Content-Length': requests.length === 2 ? '2097152' : '4',
      },
    })
  })
  await assert.rejects(creative.boardPoster(pid, '../'), APIError)
  await assert.rejects(creative.boardPoster(pid, base, AbortSignal.abort()))
  await assert.rejects(creative.boardPoster(pid, base), APIError)
  await assert.rejects(creative.boardPoster(pid, base), APIError)
  assert.equal((await creative.boardPoster(pid, base)).size, 4)
  assert.deepEqual(
    requests,
    Array(3).fill(
      '/api/v1/creative/projects/' +
        pid +
        '/revisions/' +
        base +
        '/board-poster',
    ),
  )
})
