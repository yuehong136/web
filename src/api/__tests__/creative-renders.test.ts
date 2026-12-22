import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { APIError } from '@/api/client'
import {
  renderPreview,
  renderCatalog,
  renders,
  type RenderDraft,
} from '@/api/creative-renders'

const id = (c: string) => c.repeat(32)
const hash = (c: string) => c.repeat(64)
const pin = {
  provider: 'assets' as const,
  space_id: id('1'),
  skill_id: id('2'),
  version_id: id('3'),
  version: '1.0.0',
  digest: hash('4'),
}
const draft: RenderDraft = {
  pid: id('a'),
  bid: id('b'),
  key: id('c'),
  revision: id('d'),
  choice: { pin, layer_id: id('e'), palette: 'jade' },
}
const output = {
  mime: 'image/png' as const,
  width: 1280,
  height: 720,
  frames: 1,
  fps: 0,
}
const environment = {
  protocol: 'studio-render/1',
  image: 'sha256:' + hash('1'),
  tools: {
    lock: hash('2'),
    python: '3.11.2',
    node: '24.24.0',
    react: '19',
    three: '0.188',
    remotion: '4.0',
    pillow: '9.4',
    ffmpeg: '5.1',
    chromium: '156',
  },
}
const settings = {
  ...draft.choice,
  application: 'studio',
  revision_id: draft.revision,
  profile: 'python',
  input_digest: hash('f'),
  environment: hash('7'),
}
const layer = {
  x: -70,
  y: 0,
  width: 500,
  height: 700,
  pivot: { x: 244, y: 628, angle: -20 },
}
const view = {
  id: id('f'),
  case: settings,
  input: { format: 'wide', palette: 'jade', focus: 0, layers: [layer] },
  environment,
  expires: 1893000000,
  output,
  proof: hash('5'),
  dispatches: 0,
  seconds: 150,
  retention: 3600,
}
const bytes = 'image-content'
const artifact = {
  sha256: createHash('sha256').update(bytes).digest('hex'),
  size: bytes.length,
}
const complete = {
  id: view.id,
  case: settings,
  output,
  expires: view.expires,
  artifact,
  status: 'completed',
  failure: null,
  asset_id: null,
  events: [
    'run.accepted',
    'run.queued',
    'run.started',
    'artifact.checking',
    'run.completed',
  ].map((type, i) => ({
    type,
    seq: i + 1,
    at: '2026-12-22T00:12:03.112233+00:00',
  })),
}
const list = {
  online: true,
  choices: [
    { pin, name: 'Sample', space: 'Personal', output, profile: 'python' },
  ],
  environment,
  jobs: [complete],
}
const reply = (data: unknown) =>
  new Response(JSON.stringify({ code: 0, message: '', data }), {
    headers: { 'Content-Type': 'application/json' },
  })

test('the preview only contains a bounded layer projection and a pinned version', () => {
  assert.equal(renderPreview.safeParse(view).success, true)
  for (const bad of [
    { ...view, dispatches: 1 },
    { ...view, input: { ...view.input, focus: 1 } },
    { ...view, case: { ...settings, pin: { ...pin, provider: 'core' } } },
    {
      ...view,
      input: { ...view.input, layers: [{ ...layer, asset_id: id('a') }] },
    },
    { ...view, environment: { ...environment, registry: id('1') } },
    { ...view, case: { ...settings, profile: 'remotion' } },
    { ...view, output: { ...output, mime: 'text/html' } },
  ])
    assert.equal(renderPreview.safeParse(bad).success, false)
})
test('do not offer media if unverified, not visible, or over the byte limit', () => {
  assert.equal(renderCatalog.safeParse(list).success, true)
  for (const bad of [
    { ...list, choices: [] },
    { ...list, jobs: [complete, complete] },
    {
      ...list,
      jobs: [
        {
          ...complete,
          events: complete.events.filter((e) => e.type !== 'artifact.checking'),
        },
      ],
    },
    { ...list, jobs: [{ ...complete, status: 'interrupted' }] },
    {
      ...list,
      jobs: [
        { ...complete, artifact: { ...artifact, size: 8 * 1024 * 1024 + 1 } },
      ],
    },
  ])
    assert.equal(renderCatalog.safeParse(bad).success, false)
})
test('use the same request and revision for preview and dispatch, never repost the returned geometry or code', async (t) => {
  const calls: { url: string; headers: Headers; body: unknown }[] = []
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    calls.push({
      url: new URL(url).pathname,
      headers: new Headers(init.headers),
      body: JSON.parse(String(init.body)),
    })
    return reply(calls.length === 1 ? view : complete)
  })
  const plan = await renders.preview(draft)
  await assert.rejects(
    renders.start({ ...draft, revision: id('0') }, plan),
    APIError,
  )
  await assert.rejects(
    renders.start(
      { ...draft, choice: { ...draft.choice, palette: 'brass' } },
      plan,
    ),
    APIError,
  )
  await renders.start(draft, plan)
  assert.deepEqual(
    calls.map((c) => c.body),
    [
      draft.choice,
      {
        ...draft.choice,
        approve: true,
        proof: view.proof,
        expires: view.expires,
      },
    ],
  )
  assert.equal(calls[0].url, calls[1].url + '/preview')
  for (const { headers } of calls) {
    assert.equal(headers.get('If-Match'), '"' + draft.revision + '"')
    assert.equal(headers.get('Idempotency-Key'), draft.key)
  }
  await assert.rejects(renders.read(draft, '../invalid'), APIError)
})
test('check bytes again before play or download, including same-size substitutions', async (t) => {
  const catalog = renderCatalog.parse(list)
  assert.ok(catalog.online)
  const item = catalog.jobs[0]
  let data = bytes
  t.mock.method(
    globalThis,
    'fetch',
    async () =>
      new Response(data, {
        headers: {
          'Content-Type': 'image/png',
          'Content-Length': String(data.length),
        },
      }),
  )
  assert.equal(await (await renders.content(draft, item)).text(), bytes)
  data = 'x' + bytes.slice(1)
  await assert.rejects(renders.content(draft, item), APIError)
  await assert.rejects(
    renders.content(draft, { ...item, artifact: null }),
    APIError,
  )
})

test('skill availability cannot substitute another version, add launch data or expose an unapproved tool', async (t) => {
  let response: unknown
  const posts: string[] = []
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    posts.push(new URL(url).pathname)
    assert.equal(init.method, 'POST')
    assert.deepEqual(JSON.parse(String(init.body)), pin)
    return reply(response)
  })
  const tool = list.choices[0]
  for (const state of ['off', 'offline', 'unavailable', 'available']) {
    response = state === 'available' ? { state, tool } : { state }
    assert.deepEqual(await renders.availability(pin), response)
  }
  for (response of [
    {
      state: 'available',
      tool: { ...tool, pin: { ...pin, version_id: id('a') } },
    },
    {
      state: 'available',
      tool: { ...tool, pin: { ...pin, digest: hash('e') } },
    },
    { state: 'available', tool, approve: true },
    { state: 'offline', tool },
  ])
    await assert.rejects(renders.availability(pin), APIError)
  await assert.rejects(
    renders.availability({ ...pin, provider: 'core' }),
    APIError,
  )
  assert.deepEqual(
    posts,
    Array(8).fill('/api/v1/creative/skill-renders/availability'),
  )
})
