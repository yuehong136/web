import assert from 'node:assert/strict'
import test from 'node:test'
import {
  shoots,
  batchEntry,
  skillQuote,
  type Direction,
} from '@/api/creative-shoots'
import { APIError } from '@/api/client'
const pid = 'a'.repeat(32),
  rid = 'b'.repeat(32),
  sid = 'c'.repeat(32),
  bid = 'd'.repeat(32)
const proof = '1'.repeat(64)
const direction: Direction = {
  revision_id: rid,
  target_id: pid,
  action: 'motion',
  model_id: sid,
  start: 10,
  end: 40,
  frame: 20,
  text_id: null,
  mode: 'whole',
  feather: 0,
  marks: [],
  variants: [{ picture_id: null, caption: null, prompt: 'Private' }],
  reference_ids: [],
  first_id: null,
  last_id: null,
  use_last: true,
  resolution: '480p',
  keys: [],
  language: 'en',
}
const stamp = '2026-12-20T12:23:00Z'
const receipt = {
  id: sid,
  state: 'quoted',
  created_at: stamp,
  expires_at: stamp,
  proof,
  stopping: false,
  items: [{ state: 'waiting' }],
  scope: {
    adapter: 'studio-shoot/1',
    action: 'motion',
    route: 'pair',
    track: 'v1',
    source_id: bid,
    start: 10,
    branch_id: bid,
    number: 1,
    direction,
    provider: 'VolcEngine',
    instance: 'Studio',
    model: 'flash',
    size: [1280, 720],
    seconds: 4,
    cost: {
      calls: 1,
      basis: 'estimate',
      amount_micros: 1767780,
      currency: 'CNY',
      source: 'ark',
      rate: 46,
    },
    selected_pixels: null,
    previous_unknown: false,
  },
}
const reply = (data: unknown) =>
  new Response(JSON.stringify({ data, code: 0, message: '' }), {
    headers: { 'Content-Type': 'application/json' },
  })

test('the exact same revision, amount and proof travel with explicit approval, never collection', async (t) => {
  const paths: string[] = [],
    headers: Headers[] = [],
    bodies: unknown[] = []
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    paths.push(new URL(url).pathname)
    headers.push(new Headers(init.headers))
    bodies.push(JSON.parse(String(init.body)))
    return reply(receipt)
  })
  const offer = await shoots.quote(pid, direction, pid)
  assert.equal(paths.length, 1)
  assert.equal('prompt' in offer.scope.direction.variants[0], false)
  const flags = {
    accept_metered: true,
    accept_unknown: false,
    acknowledge_previous: false,
  }
  await shoots.approve(pid, offer, direction, flags, bid)
  await shoots.change(pid, sid, 'collect')
  assert.deepEqual(
    paths.map((x) => x.slice(x.indexOf('/projects'))),
    ['', '/' + sid + '/approve', '/' + sid + '/collect'].map(
      (s) => '/projects/' + pid + '/shoots' + s,
    ),
  )
  assert.deepEqual(
    headers.map((h) => h.get('If-Match')),
    ['"' + rid + '"', '"' + rid + '"', null],
  )
  assert.deepEqual(
    headers.map((h) => h.get('Idempotency-Key')),
    [pid, bid, null],
  )
  assert.deepEqual(bodies, [
    direction,
    {
      direction,
      proof,
      max_calls: 1,
      currency: 'CNY',
      budget_micros: 1767780,
      ...flags,
    },
    {},
  ])
})
test('inconsistent cost or a foreign path cannot be approved', async (t) => {
  const spy = t.mock.method(globalThis, 'fetch', async () =>
    reply({
      ...receipt,
      scope: { ...receipt.scope, cost: { ...receipt.scope.cost, calls: 0 } },
    }),
  )
  await assert.rejects(shoots.quote(pid, direction, pid), APIError)
  await assert.rejects(shoots.change('../project', sid, 'stop'), APIError)
  assert.throws(() => shoots.frame(pid, rid, sid, -1))
  assert.equal(spy.mock.callCount(), 1)
})

test('a retained take must match a checked local shot and can never authorize a new generation', () => {
  const stamp = {
    variant: 0,
    target_id: pid,
    shoot_id: sid,
    asset_id: rid,
    digest: proof,
    proxy_digest: '2'.repeat(64),
  }
  const reused = { ...stamp, batch_id: bid }
  const skill = {
    source: 'push',
    controls: { strength: 80, mirror: false, reverse: false },
  }
  const lens = {
    ...direction,
    action: 'camera',
    model_id: null,
    skill,
    start: 0,
    end: 24,
    frame: 0,
    use_last: false,
    variants: [{ prompt: '', picture_id: null, caption: null }],
    keys: [
      { at: 0, x: 500, y: 500, zoom: 100 },
      { at: 23, x: 500, y: 500, zoom: 116 },
    ],
  }
  const inspection = {
    ...stamp,
    status: 'checked',
    curve: Array(24).fill(42),
    frames: 24,
    expected: 24,
    flags: [],
  }
  const result = {
    ...receipt,
    state: 'complete',
    items: [{ state: 'complete', inspection, asset_id: rid }],
    scope: {
      ...receipt.scope,
      provider: null,
      instance: null,
      model: null,
      action: 'camera',
      route: 'camera',
      direction: lens,
      cost: {
        basis: 'local',
        calls: 0,
        amount_micros: null,
        currency: null,
        source: null,
      },
      skill: {
        id: 'push',
        series_id: null,
        number: 1,
        title: null,
        tool: 'camera/1',
      },
    },
  }
  const item = {
    offer: result,
    direction: { ...lens, skill: { ...skill, value: '' } },
    reused,
  }
  assert.ok(batchEntry.parse(item))
  assert.equal(skillQuote.safeParse(item).success, false)
  for (const bad of [
    { reused: undefined },
    { reused: { ...reused, proxy_digest: proof } },
    { direction: { ...item.direction, keys: [] } },
    { offer: { ...result, state: 'quoted' } },
    { reused: { ...reused, asset_id: bid } },
  ]) {
    assert.equal(batchEntry.safeParse({ ...item, ...bad }).success, false)
  }
})
