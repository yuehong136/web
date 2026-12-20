import test from 'node:test'
import assert from 'node:assert/strict'
import { APIError } from '@/api/client'
import {
  imageSeries as api,
  seriesFormats,
  seriesSizes,
  type ImageSeries,
} from '@/api/image-series'

const work = '1'.repeat(32)
const template = '2'.repeat(32)
const id = '3'.repeat(32)
const rowId = '4'.repeat(32)
const field = '5'.repeat(32)
const out = '6'.repeat(32)
const runId = '7'.repeat(32)
const digest = '8'.repeat(64)
const time = '2026-12-20T13:00:00Z'
const url = '/api/v1/image-artworks/' + work + '/series/' + id
const row = {
  id: rowId,
  alias: 'North',
  values: { [field]: 'private' },
  visibility: {},
  positions: {},
  selected: ['wide' as const],
  overrides: {},
  products: {},
  background_id: null,
}
const series: ImageSeries = {
  id,
  template_id: template,
  template_name: 'Ad',
  artwork_id: work,
  base_version_id: out,
  fields: [
    { id: field, role: 'headline', value: 'A', overrides: {}, movable: true },
  ],
  objects: [],
  layered: true,
  has_background: false,
  protected_count: 1,
  sheet: { schema_version: 1, name: 'Ad', rows: [row] },
  runs: [],
  revision: 2,
  updated_at: time,
}
const output = {
  id: 'wide',
  version_id: out,
  width: 1920,
  height: 1080,
  number: 4,
  sha256: digest,
  warnings: [],
  reused: false,
  available: true,
}
const free = { provider_calls: 0, estimated_cost_usd: 0 }
const receipt = {
  id: rowId,
  alias: 'North',
  state: 'complete',
  selected: ['wide'],
  attempts: 1,
  error: null,
  outputs: [output],
}
const run = {
  ...free,
  id: runId,
  revision: 2,
  state: 'complete',
  created_at: time,
  manifest_digest: digest,
  items: [receipt],
}
const reply = (data: unknown) =>
  Response.json({ code: 0, message: 'success', data })
const invalid = (error: unknown) =>
  error instanceof APIError && error.status === 502

test('series requests use private transport, explicit revisions and the selected sheet identity', async (t) => {
  const requests: string[] = []
  t.mock.method(
    globalThis,
    'fetch',
    async (input: string, options: RequestInit) => {
      const target = new URL(String(input))
      requests.push(target.pathname)
      assert.equal(target.search, '')
      assert.equal(options.cache, 'no-store')
      if (options.method === 'PATCH') {
        assert.equal(new Headers(options.headers).get('If-Match'), '"series-2"')
        assert.deepEqual(JSON.parse(String(options.body)), {
          sheet: series.sheet,
        })
      }
      return reply(series)
    },
  )
  assert.deepEqual(await api.get(work, id), series)
  assert.deepEqual(await api.save(series, series.sheet), series)
  await assert.rejects(api.get(work, rowId), invalid)
  await assert.rejects(api.get(work, '../'), invalid)
  assert.deepEqual(requests, [url, url, url.replace(id, rowId)])
})

test('signed previews cannot change format, row or spend and delivery cannot omit a selection', async (t) => {
  const proof = {
    ...free,
    row_id: rowId,
    ticket: digest,
    valid_seconds: 1800,
    boards: seriesFormats.map((f) => ({
      id: f,
      width: seriesSizes[f][0],
      height: seriesSizes[f][1],
      warnings: [],
      error: null,
      positions: [],
      png: 'iVBORw0KGgoA',
    })),
  }
  let current: unknown = proof
  t.mock.method(
    globalThis,
    'fetch',
    async (input: string, options: RequestInit) => {
      if (String(input).endsWith('/runs'))
        assert.deepEqual(JSON.parse(String(options.body)), {
          revision: 2,
          plans: { [rowId]: digest },
          request_id: runId,
          max_calls: 0,
        })
      return reply(current)
    },
  )
  const plan = () => api.plan(work, id, 2, rowId)
  assert.deepEqual(await plan(), proof)
  for (current of [
    { ...proof, provider_calls: 1 },
    { ...proof, row_id: work },
    { ...proof, boards: [proof.boards[0], ...proof.boards.slice(0, 2)] },
    { ...proof, boards: proof.boards.map((b) => ({ ...b, width: 512 })) },
  ])
    await assert.rejects(plan(), invalid)
  const start = () => api.start(series, { [rowId]: digest }, runId)
  current = run
  assert.deepEqual(await start(), run)
  for (current of [
    { ...run, revision: 1 },
    { ...run, items: [{ ...receipt, id: work }] },
    { ...run, items: [{ ...receipt, outputs: [] }] },
    { ...run, items: [{ ...receipt, outputs: [output, output] }] },
    { ...run, state: 'partial' },
  ])
    await assert.rejects(start(), invalid)
})

test('downloads require the reviewed manifest and reject missing IDs before the request', async (t) => {
  let packs = 0
  t.mock.method(
    globalThis,
    'fetch',
    async (input: string, options: RequestInit) => {
      if (!String(input).endsWith('/export-packs')) return reply(run)
      packs++
      assert.deepEqual(JSON.parse(String(options.body)), {
        manifest_digest: digest,
        version_ids: [out],
        format: 'zip',
      })
      return new Response('test', {
        headers: { 'Content-Type': 'application/zip' },
      })
    },
  )
  const ready = await api.status(work, id, runId)
  await assert.rejects(api.status(work, id, id), invalid)
  await assert.rejects(api.pack(work, id, ready, [work], 'zip'), invalid)
  await assert.rejects(api.pack(work, id, ready, [out, out], 'png'), invalid)
  assert.equal((await api.pack(work, id, ready, [out], 'zip')).size, 4)
  assert.equal(packs, 1)
})

test('the server must return exactly the pinned source, version, layer and role', async (t) => {
  const input = {
    artwork_id: rowId,
    version_id: out,
    layer_id: null,
    role: 'product' as const,
  }
  const pin = { ...input, id, title: 'Poster', number: 8, digest }
  let current: unknown = pin
  t.mock.method(globalThis, 'fetch', async () => reply(current))
  assert.deepEqual(await api.pin(work, input, id), pin)
  for (current of [
    { ...pin, role: 'background' },
    { ...pin, layer_id: work },
    { ...pin, version_id: work },
  ])
    await assert.rejects(api.pin(work, input, id), invalid)
})
