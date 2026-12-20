import assert from 'node:assert/strict'
import test from 'node:test'
import { APIError } from '@/api/client'
import {
  imageArtworks as api,
  layerOutput,
  type LayerOutput,
} from '@/api/image-artworks'

const work = 'a'.repeat(32)
const parent = 'b'.repeat(32)
const child = 'c'.repeat(32)
const image = 'd'.repeat(32)
const request = 'request-123'
const path = '/api/v1/image-artworks/' + work
const versionPath = path + '/versions/' + parent
const date = '2026-12-19T10:00:01.000000+00:00'
const canvas = {
  width: 640,
  height: 480,
  unit: 'px',
  color_space: 'srgb',
} as const
const base = {
  layer_id: '1'.repeat(32),
  source_file_id: image,
  source_width: 640,
  source_height: 480,
  bounds: [0, 0, 640, 480],
  z_index: 0,
  opacity: 1,
  visible: true,
  mode: 'raster' as const,
  transform: { dx: 0, dy: 0, scale_x: 1, scale_y: 1, rotate_deg: 0 },
}
const upper = {
  ...base,
  z_index: 1,
  layer_id: '2'.repeat(32),
  source_file_id: '3'.repeat(32),
  bounds: [2, 3, 510, 350],
}
const output: LayerOutput = { kind: 'layers', canvas, layers: [base, upper] }
const version = {
  schema_version: 1,
  artwork_id: work,
  version_id: child,
  parent_version_id: parent,
  created_at: date,
  operation: 'compose',
  batch_id: null,
  output_index: null,
  inputs: [],
  mask_file_id: null,
  output,
}
const detail = {
  id: work,
  title: 'Edition',
  revision: 3,
  updated_at: date,
  primary_version_id: null,
  cover_version_id: child,
  cover_file_id: null,
  thumbnail_file_id: null,
  version_count: 2,
  versions: { items: [], next_cursor: null },
}
function ok(data: unknown, status = 200) {
  return new Response(JSON.stringify({ code: 0, message: 'success', data }), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}
const invalid = (error: unknown) =>
  error instanceof APIError && error.status === 502

test('only enables a supported protocol and defaults to read-only without an explicit write flag', async (t) => {
  const caps = {
    enabled: true,
    compose: false,
    schema_versions: [1],
    render_formats: [],
    max_manifest_bytes: 262144,
  }
  const responses = [
    ok({ ...caps, enabled: false }),
    ok({ ...caps, schema_versions: [2] }),
    ok(caps),
  ]
  t.mock.method(globalThis, 'fetch', async () => responses.shift())
  assert.equal(await api.capabilities(), null)
  assert.equal(await api.capabilities(), null)
  assert.equal((await api.capabilities())?.write, false)
})

test('immutable layer saves carry the parent and private manifest in the body without a generation call', async (t) => {
  const calls: string[] = []
  const replies = [
    ok(version, 201),
    ok({ ...version, parent_version_id: null }, 201),
    ok({ ...version, artwork_id: child }),
    ok({ ...version, version_id: parent }),
  ]
  t.mock.method(globalThis, 'fetch', async (input: URL, init: RequestInit) => {
    const url = new URL(String(input))
    calls.push(init.method + ' ' + url.pathname)
    assert.equal(url.search, '')
    if (init.method === 'POST')
      assert.deepEqual(JSON.parse(String(init.body)), {
        request_id: request,
        parent_version_id: parent,
        operation: 'compose',
        output,
      })
    return replies.shift()
  })
  assert.deepEqual(await api.compose(work, parent, output, request), version)
  await assert.rejects(api.compose(work, parent, output, request), invalid)
  await assert.rejects(api.version(work, child), invalid)
  await assert.rejects(api.version(work, child), invalid)
  await assert.rejects(api.version(work, '../../other'), invalid)
  assert.deepEqual(calls, [
    'POST ' + path + '/versions',
    'POST ' + path + '/versions',
    'GET ' + path + '/versions/' + child,
    'GET ' + path + '/versions/' + child,
  ])
})

test('composed versions are local layered children, never generation results or cross-artwork inputs', async (t) => {
  const mutations = [
    { inputs: [{ role: 'reference', file_id: image, version_id: parent }] },
    { parent_version_id: null },
    { parent_version_id: child },
    { batch_id: image },
    { output_index: 0 },
    { mask_file_id: image },
    { output: { kind: 'flat', file_id: image } },
  ]
  const replies = [
    ok(version),
    ...mutations.map((fields) => ok({ ...version, ...fields })),
  ]
  t.mock.method(globalThis, 'fetch', async () => replies.shift())
  assert.deepEqual(await api.version(work, child), version)
  for (let i = 0; i < mutations.length; i++)
    await assert.rejects(api.version(work, child), invalid)
})

test('rejects invalid geometry, unsafe layer overrides and mismatched text modes before submission', async (t) => {
  const spy = t.mock.method(globalThis, 'fetch', async () => {
    throw new Error('unexpected request')
  })
  for (const data of [
    { ...output, layers: [base, upper, upper] },
    { ...output, layers: [base, { ...upper, layer_id: base.layer_id }] },
    {
      ...output,
      layers: [base, { ...upper, source_width: 32768, source_height: 12000 }],
    },
    { ...output, layers: [base, { ...upper, mode: 'text' }] },
    { ...output, layers: [base, { ...upper, opacity: 1.01 }] },
    {
      ...output,
      layers: [{ ...base, transform: { ...base.transform, dx: 1 } }, upper],
    },
    { ...output, layers: [base, { ...upper, bounds: [10, 50, 9, 170] }] },
    { ...output, layers: [base, { ...upper, bounds: [0, 1, 3, 8, 12] }] },
    {
      ...output,
      layers: [base, { ...upper, url: 'https://example.invalid/assets' }],
    },
  ]) {
    assert.equal(layerOutput.safeParse(data).success, false)
    await assert.rejects(
      api.compose(work, parent, data as LayerOutput, request),
      invalid,
    )
  }
  assert.equal(spy.mock.callCount(), 0)
})

test('requires private PNG previews and never puts caption text in a URL', async (t) => {
  const message = {
    value: 'private',
    size_px: 18,
    line_height_px: 20,
    align: 'left' as const,
    font_key: 'family',
    color: '#112233',
  }
  const replies = [
    new Response(new Uint8Array([137, 80, 78, 71]), {
      headers: { 'Content-Type': 'image/png' },
    }),
    new Response('not a PNG', { headers: { 'Content-Type': 'text/html' } }),
    new Response(JSON.stringify({ detail: 'text_overflow' }), {
      status: 422,
      headers: { 'Content-Type': 'application/json' },
    }),
  ]
  t.mock.method(globalThis, 'fetch', async (input: URL, init: RequestInit) => {
    const url = new URL(String(input))
    assert.equal(
      url.pathname,
      versionPath + '/layers/' + upper.layer_id + '/preview',
    )
    assert.equal(url.search, '')
    assert.equal(init.cache, 'no-store')
    assert.equal(init.redirect, 'error')
    assert.deepEqual(JSON.parse(String(init.body)), { text: message })
    return replies.shift()
  })
  const preview = () => api.preview(work, parent, upper.layer_id, message)
  assert.equal((await preview()).size, 4)
  await assert.rejects(preview(), invalid)
  await assert.rejects(
    preview(),
    (e) =>
      e instanceof APIError &&
      e.status === 422 &&
      e.message === 'text_overflow',
  )
})

test('text suggestions are owner-only reads and never accept provider metadata', async (t) => {
  const replies = [
    ok({ text: 'CITRA' }),
    ok({ text: null }),
    ok({ text: 'CITRA', raw: 'other' }),
    ok({ text: 'X'.repeat(4097) }),
  ]
  t.mock.method(globalThis, 'fetch', async (input: URL, init: RequestInit) => {
    const url = new URL(String(input))
    assert.equal(
      url.pathname,
      versionPath + '/layers/' + upper.layer_id + '/text-suggestion',
    )
    assert.equal(url.search, '')
    assert.equal(init.cache, 'no-store')
    assert.equal(init.body, undefined)
    return replies.shift()
  })
  const read = () => api.textSuggestion(work, parent, upper.layer_id)
  assert.equal(await read(), 'CITRA')
  assert.equal(await read(), null)
  await assert.rejects(read)
  await assert.rejects(read)
  await assert.rejects(api.textSuggestion(work, parent, '../other'))
})

test('edits and removals require the revision and use a stable idempotency key', async (t) => {
  const responses = [
    ok(detail),
    ok({ favorite: true, revision: 4 }),
    ok({ removed: true, retained_file_count: 2 }),
  ]
  const requests: [string, string, string | null, string | null][] = []
  t.mock.method(globalThis, 'fetch', async (input: URL, init: RequestInit) => {
    const headers = new Headers(init.headers)
    requests.push([
      init.method!,
      new URL(String(input)).pathname,
      headers.get('If-Match'),
      headers.get('Idempotency-Key'),
    ])
    return responses.shift()
  })
  await api.patch(work, 2, { title: 'Edition' }, request)
  await api.favorite(work, parent, true)
  await api.remove(work, parent, 4, request)
  assert.deepEqual(requests, [
    ['PATCH', path, '"artwork-2"', null],
    ['PUT', versionPath + '/favorite', null, null],
    ['DELETE', versionPath, '"artwork-4"', request],
  ])
})

test('rejects a repeating search cursor, a substituted render job, and an incomplete final PNG', async (t) => {
  const job = {
    id: child,
    purpose: 'export',
    state: 'ready',
    file_id: image,
    width: 640,
    height: 480,
    error_code: null,
  }
  const responses = [
    ok({ items: [], next_cursor: 'loop' }),
    ok(job),
    ok({ ...job, width: null }),
    ok({ ...job, purpose: 'thumbnail' }),
  ]
  t.mock.method(globalThis, 'fetch', async () => responses.shift())
  await assert.rejects(api.search({ favorite: true }, 'loop'), invalid)
  await assert.rejects(api.poll(work, parent), invalid)
  await assert.rejects(api.poll(work, child), invalid)
  await assert.rejects(api.render(work, parent, 'export', request), invalid)
})
