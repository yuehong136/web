import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import test from 'node:test'
import { APIError } from '@/api/client'
import { experience } from '@/api/creative-experience'
import type { Asset, Clip } from '@/api/creative-document'
import type { SkillCard, SkillRequest } from '@/api/creative-recipes'

const id = '1'.repeat(32),
  series = '2'.repeat(32),
  target = '3'.repeat(32),
  revision = '4'.repeat(32)
const sha = (s: string) => createHash('sha256').update(s).digest('hex')
const p = { x: 511, y: 210, zoom: 110 }
const q = { x: 610, y: 525, zoom: 152 }
const camera = {
  tool: 'camera/1' as const,
  points: [
    { at: 0, ...p },
    { at: 10000, ...q },
  ],
}
const card: SkillCard = {
  id,
  series_id: series,
  number: 2,
  mine: true,
  binding: null,
  visibility: 'private',
  created_at: '2026-12-21T01:00:00Z',
  package: {
    title: '岚 · 举起',
    schema_version: 'cairvo-skill/1',
    recipe: camera,
  },
}
const digest = sha(
  JSON.stringify({
    recipe: { points: camera.points, tool: camera.tool },
    schema_version: card.package.schema_version,
    title: card.package.title,
  }),
)
const placement = { revision_id: revision, target_id: target }
const post: SkillRequest = {
  ...placement,
  skill: {
    source: id,
    controls: { mirror: false, reverse: false, strength: 100 },
    value: '',
  },
  start: 0,
  end: 72,
  frame: 12,
  model_id: null,
  language: 'en',
}
const reply = (data: unknown) =>
  new Response(JSON.stringify({ code: 0, message: '', data }), {
    headers: { 'Content-Type': 'application/json' },
  })
const clip: Clip = {
  id: target,
  take_id: id,
  shot_id: series,
  frames: 60,
  in_frame: 10,
  locked: false,
  fit: 'cover',
}
const asset: Asset = {
  id: target,
  name: 'shot',
  origin: {
    kind: 'shoot',
    action: 'camera',
    index: 0,
    raw: false,
    source_id: series,
  },
  properties: { width: 1280, height: 720, sound: false, frames: 72 },
  created_at: '2026-12-21T01:00:00Z',
  kind: 'video',
  size: 10,
  digest,
  variants: ['proxy'],
}
test('derive from the exact cut, returned asset and used source range only', async (t) => {
  const captured = {
    ...placement,
    dispatches: 0,
    used: 60,
    frames: 72,
    offset: 10,
    controls: null,
    asset_id: target,
    shoot_id: series,
    asset_digest: digest,
    camera,
    plate: {
      asset_id: id,
      digest,
      fit: 'cover',
      crop: 500,
      format: 'tall',
      in_frame: 0,
    },
  }
  let data: unknown = captured
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    assert(
      new URL(url).pathname.endsWith('/projects/' + id + '/skills/capture'),
    )
    assert.deepEqual(JSON.parse(String(init.body)), placement)
    const headers = new Headers(init.headers)
    assert.equal(headers.get('If-Match'), '"' + revision + '"')
    assert(!headers.has('Idempotency-Key'))
    return reply(data)
  })
  const use = () => experience.capture(id, revision, clip, asset)
  assert.deepEqual(await use(), captured)
  for (const invalid of [
    { asset_id: series },
    { shoot_id: id },
    { asset_digest: sha('other') },
    { offset: 11 },
    { frames: 73 },
    { used: 62 },
    { plate: { ...captured.plate, asset_id: asset.id } },
    { target_id: id },
    { dispatches: 1 },
    { script: 'forbidden' },
  ]) {
    data = { ...captured, ...invalid }
    await assert.rejects(use(), APIError)
  }
})

test('match the head, previous edition, approval counts and exact key interval', async (t) => {
  const current = {
    id,
    number: 2,
    digest,
    keys: [
      { at: 0, ...p },
      { at: 71, ...q },
    ],
    captions: [],
  }
  const earlier = {
    id: series,
    number: 1,
    digest: sha('first'),
    problem: 'skill_hold_fit',
  }
  const stats = { approved: 1, completed: 1, on_cut: 1, adjusted: 0 }
  const result = {
    ...placement,
    start: 0,
    end: 72,
    format: 'wide',
    dispatches: 0,
    crop: 500,
    current,
    previous: earlier,
    outcomes: { [id]: stats },
  }
  let response: unknown = result
  const spy = t.mock.method(
    globalThis,
    'fetch',
    async (url: string, init: RequestInit) => {
      assert(new URL(url).pathname.endsWith('/skills/compare'))
      assert.deepEqual(JSON.parse(String(init.body)), post)
      return reply(response)
    },
  )
  const use = () => experience.compare(id, card, post)
  assert.deepEqual(await use(), result)
  for (const invalid of [
    { ...card, mine: false },
    { ...card, visibility: 'retired' as const },
  ])
    await assert.rejects(experience.compare(id, invalid, post), APIError)
  await assert.rejects(
    experience.compare(id, card, { ...post, model_id: id }),
    APIError,
  )
  assert.equal(spy.mock.callCount(), 1)
  for (const invalid of [
    { current: { ...current, keys: [...current.keys, ...current.keys] } },
    { current: { ...current, digest: earlier.digest } },
    { current: { ...current, captions: ['incompatible'] } },
    { previous: { ...earlier, number: 2 } },
    { outcomes: { [id]: { ...stats, on_cut: null } } },
    { outcomes: { [series]: { ...stats, completed: 0 } } },
    { outcomes: { [target]: stats } },
    { dispatches: 1 },
    { start: 3 },
    { crop: 745 },
    { revision_id: id },
  ]) {
    response = { ...result, ...invalid }
    await assert.rejects(use(), APIError)
  }
})

test('only download the bytes offered for the inspected package', async (t) => {
  const data = 'mock fixture'
  const meta = {
    edition_id: id,
    number: 2,
    name: 'cairvo-camera-abcde12345678901',
    digest,
    reference: JSON.stringify(card.package),
    frame_map:
      '{\n' +
      Array.from(
        { length: 287 },
        (_, i) => '"' + (i + 2) + '":[0,' + (i + 1) + ']',
      ).join(',\n') +
      '\n}\n',
    instructions: '# Test',
    host_policy: 'policy:\n  allow_implicit_invocation: false\n',
    bytes: data.length,
    sha256: sha(data),
  }
  let raw = data
  let response: unknown = meta
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    const link = new URL(url)
    assert.equal(link.searchParams.get('language'), 'zh')
    assert.equal(init.cache, 'no-store')
    if (link.pathname.endsWith('/kit.zip')) {
      assert.equal(link.searchParams.get('expected'), meta.sha256)
      return new Response(raw, {
        headers: {
          'Content-Type': 'application/zip',
          'Content-Length': String(raw.length),
        },
      })
    }
    assert(
      link.pathname.endsWith('/skills/' + series + '/editions/' + id + '/kit'),
    )
    return reply(response)
  })
  const read = () => experience.guide(card, 'zh')
  const file = await read()
  assert.deepEqual(file, meta)
  assert.equal(await (await experience.download(card, 'zh', file)).text(), data)
  raw = 'x' + raw.slice(1)
  await assert.rejects(experience.download(card, 'zh', file), APIError)
  for (const invalid of [
    { number: 1 },
    { name: '../bad' },
    { reference: '?' },
    { host_policy: undefined },
    { frame_map: null },
    { frame_map: meta.frame_map.replace('"244":[0,243]', '"244":[0,242]') },
    { frame_map: meta.frame_map.replace('{', '{"24":null,') },
    { host_policy: 'policy:\n  allow_implicit_invocation: true\n' },
    { digest: sha('other') },
    { reference: JSON.stringify({ ...card.package, title: 'other' }) },
  ]) {
    response = { ...meta, ...invalid }
    await assert.rejects(read(), APIError)
  }
})
