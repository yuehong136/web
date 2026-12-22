import assert from 'node:assert/strict'
import test from 'node:test'
import { missionActivity } from '@/api/creative-activity'
import type { Mission } from '@/api/creative-missions'
import { APIError } from '@/api/client'
const pid = '1'.repeat(32),
  branch = '2'.repeat(32),
  mid = '3'.repeat(32),
  revision = '4'.repeat(32),
  target = '5'.repeat(32)
const mission = {
  id: mid,
  revision_id: revision,
  kind: 'batch',
  steps: [{ target_id: target }],
  budget: { calls: 0 },
  event_seq: 1,
} as Mission
const stamp = {
  seq: 1,
  state: 'queued',
  target_id: null,
  at: '2026-12-22T01:43:00+00:00',
  pending: 1,
  completed: 0,
  action: null,
}
const page = {
  mission_id: mid,
  branch_id: branch,
  revision_id: revision,
  cursor: 1,
  truncated: false,
  events: [stamp],
}
const running = {
  ...stamp,
  seq: 2,
  state: 'running',
  action: 'restart_local',
  target_id: target,
  pending: 0,
}
const reply = (data: unknown) =>
  new Response(JSON.stringify({ code: 0, message: '', data }), {
    headers: { 'Content-Type': 'application/json' },
  })
test('activity reconnect appends only the contiguous suffix for this mission', async (t) => {
  const urls: URL[] = []
  let data: unknown = page
  t.mock.method(
    globalThis,
    'fetch',
    async (url: string, options: RequestInit) => {
      assert.equal(options.method, 'GET')
      urls.push(new URL(url))
      return reply(data)
    },
  )
  const prior = await missionActivity(pid, branch, mission)
  assert.deepEqual(prior, page)
  data = { ...page, cursor: 2, events: [running] }
  const next = await missionActivity(
    pid,
    branch,
    { ...mission, event_seq: 2 },
    prior,
  )
  assert.deepEqual(next.events, [stamp, running])
  data = { ...page, cursor: 2, events: [] }
  assert.deepEqual(await missionActivity(pid, branch, mission, next), next)
  assert.ok(
    urls[0].pathname.endsWith(
      '/projects/' + pid + '/missions/' + mid + '/events',
    ),
  )
  assert.equal(urls[0].searchParams.get('branch_id'), branch)
  assert.deepEqual(
    urls.map((u) => u.searchParams.get('after')),
    ['0', '1', '2'],
  )
  await assert.rejects(missionActivity(pid, target, mission, next), APIError)
  assert.equal(urls.length, 3)
})
test('rejects foreign, replayed, incomplete and impossible progress or extra fields', async (t) => {
  let response: unknown
  t.mock.method(globalThis, 'fetch', async () => reply(response))
  for (const patch of [
    { branch_id: pid },
    { revision_id: pid },
    { mission_id: pid },
    { truncated: true },
    { events: [] },
    { events: [stamp, stamp], cursor: 2 },
    { events: [{ ...stamp, completed: 1 }] },
    { events: [{ ...stamp, prompt: 'extra' }] },
    { events: [{ ...running, seq: 1, target_id: pid }] },
    { events: [{ ...stamp, action: 'restart_local' }] },
    { events: [{ ...stamp, at: 'later' }] },
    { events: [{ ...stamp, state: 'complete' }] },
  ]) {
    response = { ...page, ...patch }
    await assert.rejects(missionActivity(pid, branch, mission), APIError)
  }
})
