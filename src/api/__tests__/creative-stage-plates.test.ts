import assert from 'node:assert/strict'
import test from 'node:test'
import { creative, newId } from '@/api/creative'
import {
  stageAPI,
  type FrameUpload,
  type PlateName,
} from '@/api/creative-stage'

const pid = newId()
test('layered files read only a saved version and omit hidden pixels unless opted in', async (t) => {
  const revision = newId()
  const urls: string[] = []
  let mime = 'image/vnd.adobe.photoshop',
    length = 4
  t.mock.method(
    globalThis,
    'fetch',
    async (url: string, config: RequestInit) => {
      urls.push(String(url))
      assert.ok(!config.body)
      return new Response('8BPS', {
        headers: { 'content-type': mime, 'content-length': String(length) },
      })
    },
  )
  const psd = await creative.boardFile(pid, revision, 'psd')
  assert.equal(psd.type, mime)
  const base =
    '/creative/projects/' + pid + '/revisions/' + revision + '/board.'
  assert.ok(urls[0].endsWith(base + 'psd'))
  await assert.rejects(
    creative.boardFile(pid, revision, 'ora'),
    /media_offline/,
  )
  mime = 'image/openraster'
  const ora = await creative.boardFile(pid, revision, 'ora', true)
  assert.equal(ora.type, mime)
  assert.ok(urls.at(-1)?.endsWith(base + 'ora?include_hidden=yes'))
  length = 268435457
  await assert.rejects(
    creative.boardFile(pid, revision, 'ora'),
    /media_offline/,
  )
  assert.throws(
    () => creative.boardFile(pid, '../other', 'psd'),
    /studio_not_found/,
  )
  assert.equal(urls.length, 4)
})
const png = new Blob(['fixture'], { type: 'image/png' })
const input: FrameUpload = {
  key: newId(),
  format: 'wide',
  frame: 156,
  language: 'zh',
  planes: [
    { piece: 'figure', png },
    { piece: 'prop', png },
  ],
}
function item(piece: PlateName) {
  return {
    id: newId(),
    name: piece,
    digest: 'a'.repeat(64),
    size: 652,
    kind: 'image',
    created_at: '2026-12-20T01:02:03Z',
    variants: ['original', 'proxy'],
    properties: { frames: 0, sound: false, width: 640, height: 540 },
    origin: {
      kind: 'upload',
      kit: 'stage-frame/1',
      piece,
      plate: {
        format: 'wide',
        frame: 156,
        x: 50,
        y: 75,
        width: 500,
        height: 750,
      },
    },
  }
}
const figure = item('figure')
const prop = item('prop')
function reply(items: unknown[]) {
  return new Response(JSON.stringify({ code: 0, data: { items } }), {
    headers: { 'Content-Type': 'application/json' },
  })
}

test('the selected transparent plates use one project request and one replay key', async (t) => {
  const fetch = t.mock.method(
    globalThis,
    'fetch',
    async (url: string, config: RequestInit) => {
      const endpoint = new URL(url, 'http://localhost')
      assert.ok(
        endpoint.pathname.endsWith(
          '/creative/projects/' + pid + '/stage-frames/uploads',
        ),
      )
      assert.deepEqual(Object.fromEntries(endpoint.searchParams), {
        gate: 'wide',
        frame: '156',
        language: 'zh',
      })
      assert.equal(
        new Headers(config.headers).get('idempotency-key'),
        input.key,
      )
      assert.ok(config.body instanceof FormData)
      assert.deepEqual(Array.from(config.body.keys()), ['file', 'file'])
      assert.deepEqual(
        config.body.getAll('file').map((v) => v instanceof File && v.name),
        ['figure.png', 'prop.png'],
      )
      return reply([figure, prop])
    },
  )
  assert.deepEqual(await stageAPI.layers(pid, input), [figure, prop])
  assert.equal(fetch.mock.callCount(), 1)
})
test('rejects empty, ambiguous, reversed, oversized or non-PNG groups before upload', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => {
    throw new Error('unexpected network')
  })
  for (const change of [
    { planes: [] },
    { frame: 43200 },
    { frame: -1 },
    { frame: 1.5 },
    { planes: [...input.planes].reverse() },
    { planes: [...input.planes, input.planes[0]] },
    ...[
      new Blob([], { type: 'image/png' }),
      new Blob(['x'], { type: 'image/jpeg' }),
      new Blob([new ArrayBuffer(5242881)], { type: 'image/png' }),
    ].map((png) => ({ planes: [{ ...input.planes[0], png }] })),
  ])
    await assert.rejects(
      stageAPI.layers(pid, { ...input, ...change }),
      /invalid_media/,
    )
  assert.equal(fetch.mock.callCount(), 0)
})
test('a response must match the requested frame, part order and native crop grid', async (t) => {
  let active: unknown[] = []
  t.mock.method(globalThis, 'fetch', async () => reply(active))
  for (const group of [
    [figure],
    [figure, { ...prop, id: figure.id }],
    [prop, figure],
    [figure, { ...prop, origin: { ...prop.origin, kit: 'other' } }],
    [figure, { ...prop, properties: { ...prop.properties, width: 620 } }],
    ...[{ x: 51 }, { y: 300 }, { format: 'square' }, { frame: 155 }].map(
      (rect) => [
        figure,
        {
          ...prop,
          origin: { ...prop.origin, plate: { ...prop.origin.plate, ...rect } },
        },
      ],
    ),
  ]) {
    active = group
    await assert.rejects(
      stageAPI.layers(pid, input),
      group.length === 2 ? /invalid_media/ : /invalid_document/,
    )
  }
})
