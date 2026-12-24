import assert from 'node:assert/strict'
import test from 'node:test'
import { jobs } from '@/api/creative-jobs'
import type { Takes } from '@/api/creative-takes'
const id = (n: string) => n.repeat(32)
const pid = id('1'),
  first = id('a'),
  second = id('b')
const hash = (n: string) => n.repeat(64)
const receipt = (key: 'A' | 'B', extra: object = {}) => ({
  id: key === 'A' ? first : second,
  state: 'complete',
  kind: 'plan',
  clip_id: id('2'),
  revision_id: id('3'),
  created_at: '2026-12-24T09:00:00Z',
  model: null,
  items: [],
  error: null,
  sha256: null,
  bytes: null,
  tokens: null,
  cost_usd: null,
  price_source: null,
  motion: {
    scope: 'action',
    intent: 'sequence',
    base: hash('c'),
    patch: {
      scope: 'action',
      note: 'Walk',
      tracks: { nod: [{ frame: 40, value: 6, ease: 'smooth' }] },
    },
  },
  directive: {
    asset: hash('d'),
    build: hash('e'),
    engine: 'bpy',
    skill: 'acting',
    version: '1.0.0',
    digest: hash('f'),
    considered: ['acting'],
    protocol: '2026-07-28',
    tool: 'compose_movement',
    approval: hash(key === 'A' ? '1' : '2'),
    steps: [
      'build_character',
      'animate_scene',
      'render_frames',
      'export_scene',
    ],
    calls: ['inspect_scene', 'compose_movement'],
  },
  group: {
    id: first,
    key,
    label: key === 'A' ? '克制' : '急切',
    feet: { origin: 'source', digest: hash('9') },
    ...extra,
  },
})
const reply = (items: unknown[]) =>
  new Response(JSON.stringify({ code: 0, message: '', data: { items } }), {
    headers: { 'Content-Type': 'application/json' },
  })

test('one request makes both takes and hands back the one that keeps the choice', async (t) => {
  const body = { feet: 'source' } as Takes
  t.mock.method(
    globalThis,
    'fetch',
    async (url: string, options: RequestInit) => {
      assert.ok(url.endsWith('/creative/projects/' + pid + '/takes'))
      assert.equal(options.method, 'POST')
      assert.deepEqual(JSON.parse(String(options.body)), body)
      assert.equal(new Headers(options.headers).get('Idempotency-Key'), id('7'))
      return reply([receipt('A'), receipt('B')])
    },
  )
  const job = await jobs.takes(pid, body, id('7'))
  assert.equal(job.id, first)
  assert.equal(job.group?.label, '克制')
})

test('a choice names the exact take and the one it replaces', async (t) => {
  const sent: unknown[] = []
  const choice = { job_id: second, approval: hash('2') }
  t.mock.method(
    globalThis,
    'fetch',
    async (url: string, options: RequestInit) => {
      assert.ok(url.endsWith('/takes/' + first + '/choice'))
      sent.push(JSON.parse(String(options.body)))
      return reply([receipt('A', { choice }), receipt('B')])
    },
  )
  const take = receipt('B') as unknown as Parameters<typeof jobs.choose>[1]
  const lead = await jobs.choose(pid, take, first)
  assert.deepEqual(sent, [{ ...choice, previous: first }])
  assert.deepEqual(lead.group?.choice, choice)
  await assert.rejects(jobs.choose(pid, { ...take, state: 'running' }, null))
  assert.equal(sent.length, 1)
})

test('a pair that contradicts itself is not shown', async (t) => {
  const choice = { job_id: first, approval: hash('1') }
  const broken = [
    [receipt('A')],
    [receipt('B'), receipt('A')],
    [receipt('A'), receipt('B', { id: second })],
    [receipt('A'), receipt('B', { choice })],
    [receipt('A'), { ...receipt('B'), motion: undefined }],
    [receipt('A'), receipt('B'), receipt('B')],
  ]
  let items: unknown[] = [receipt('A'), receipt('B')]
  t.mock.method(globalThis, 'fetch', async () => reply(items))
  await jobs.takes(pid, {} as Takes, id('7'))
  for (items of broken)
    await assert.rejects(jobs.takes(pid, {} as Takes, id('7')))
})

// Until the one answer is stored, the name and the footsteps only hold a place.
const asked = (key: 'A' | 'B', extra: object = {}) => {
  const job = receipt(key)
  return {
    ...job,
    state: 'running',
    model: 'planner-one',
    directive: undefined,
    motion: { ...job.motion, patch: null },
    group: {
      id: first,
      key,
      label: key,
      feet: { origin: 'source', digest: hash('8') },
      answered: false,
    },
    ...extra,
  }
}

test('one sentence is sent as one request and answers with a pair that waits', async (t) => {
  const body = { goal: 'x', confirm_one_call: true } as Takes
  const send = t.mock.method(
    globalThis,
    'fetch',
    async (url: string, options: RequestInit) => {
      assert.ok(url.endsWith('/creative/projects/' + pid + '/takes'))
      assert.deepEqual(JSON.parse(String(options.body)), body)
      return reply([asked('A'), asked('B')])
    },
  )
  const job = await jobs.takes(pid, body, id('7'))
  assert.equal(job.id, first)
  assert.equal(job.group?.answered, false)
  assert.equal(send.mock.callCount(), 1)
})

test('a finished take without a name or footsteps is not shown', async (t) => {
  const label = '克制'
  const feet = { origin: 'source', digest: hash('9') }
  let group: object = { label, feet }
  t.mock.method(globalThis, 'fetch', async () =>
    reply([receipt('A', group), receipt('B')]),
  )
  await jobs.takes(pid, {} as Takes, id('7'))
  for (group of [
    { answered: false },
    { label: undefined },
    { feet: { origin: 'source' } },
    { label: '' },
  ])
    await assert.rejects(jobs.takes(pid, {} as Takes, id('7')))
})

test('a pair whose answer never came cannot be continued', async (t) => {
  const send = t.mock.method(globalThis, 'fetch', async () =>
    reply([asked('A'), asked('B')]),
  )
  type Job = Parameters<typeof jobs.change>[1]
  const lost = asked('A', { state: 'interrupted' }) as unknown as Job
  await assert.rejects(jobs.change(pid, lost, 'resume'))
  assert.equal(send.mock.callCount(), 0)
})
