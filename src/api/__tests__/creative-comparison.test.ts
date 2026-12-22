import assert from 'node:assert/strict'
import test from 'node:test'
import { APIError } from '@/api/client'
import { compareTakes } from '@/api/creative-comparison'
import type { MissionDetail } from '@/api/creative-missions'
import { director } from '@/api/creative-director'

const id = (n: number) => n.toString(16).padStart(32, '0')
const hash = (n: number) => id(n).repeat(2)
const pid = id(20)
const report = (target: number, shot: number) => ({
  target_id: id(target),
  shoot_id: id(shot),
  asset_id: id(shot + 10),
  variant: 0,
  digest: hash(shot),
  proxy_digest: hash(shot + 3),
  status: 'checked',
  frames: 3,
  expected: 3,
  curve: [80, 120, 128],
  flags: [],
})
const before = [report(1, 3), report(2, 4)]
const after = report(2, 5)
const asset = (s: typeof after) => ({
  id: s.asset_id,
  digest: s.digest,
  origin: { kind: 'shoot', source_id: s.shoot_id },
  name: 'Lan',
  size: 64,
  kind: 'video',
  variants: ['proxy'],
  properties: { width: 1280, height: 720, sound: false, frames: 3 },
  created_at: '2026-12-22',
})
const detail = {
  mission: {
    kind: 'batch',
    id: id(6),
    parent_id: id(7),
    revision_id: id(8),
    scope: { inspect_id: id(9), targets: [id(1), id(2)], reframe: [id(2)] },
    steps: [{ target_id: id(2), shoot_id: id(5), state: 'complete' }],
  },
  assets: [asset(after)],
  shoots: [
    {
      id: id(5),
      scope: { action: 'camera' },
      items: [{ asset_id: after.asset_id, inspection: after }],
    },
  ],
} as unknown as MissionDetail
const page = {
  mission_id: id(6),
  report_id: id(7),
  revision_id: id(8),
  origin_id: id(9),
  branch_id: id(10),
  rule: 'framing/1',
  automatic: true,
  proof: hash(12),
  before,
  after: [after],
  assets: before.map(asset),
  retainable: [id(1)],
  exceptions: [id(1)],
  findings: before.map((b, i) => ({
    target_id: b.target_id,
    shoot_id: b.shoot_id,
    asset_id: b.asset_id,
    digest: b.digest,
    proxy_digest: b.proxy_digest,
    variant: 0,
    subject: 'clear',
    framing: i ? 'defect' : 'clear',
    continuity: 'clear',
    verdict: i ? 'defect' : 'clear',
    observation: '星仪',
    recommendation: '留白',
    samples: [1, 0, 1, 2].map((frame, j) => ({
      frame,
      image: i * 4 + j + 1,
      sha256: hash(i * 4 + j + 1),
    })),
    evidence: i ? [8, 5, 4] : [4, 1, 7],
  })),
}
test('matching local evidence resolves and cross-wired tasks, images and results fail closed', async (t) => {
  let data: unknown = page
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    assert.ok(
      url.endsWith(
        '/projects/' +
          pid +
          '/missions/' +
          id(6) +
          '/comparison?branch_id=' +
          id(10),
      ),
    )
    return new Response(JSON.stringify({ code: 0, message: '', data }), {
      headers: { 'Content-Type': 'application/json' },
    })
  })
  const get = () => compareTakes(pid, id(10), detail)
  assert.deepEqual(await get(), page)
  for (const override of [
    { origin_id: id(18) },
    { report_id: id(18) },
    { mission_id: id(23) },
    { revision_id: id(17) },
    { branch_id: id(16) },
    { after: [{ ...after, proxy_digest: hash(31) }] },
    { before: [...before].reverse() },
    { assets: before.map(asset).reverse() },
    { retainable: [id(2)] },
    { exceptions: [id(2)] },
    { findings: [page.findings[0], { ...page.findings[1], evidence: [8, 5] }] },
    { findings: [{ ...page.findings[0], evidence: [4, 7] }, page.findings[1]] },
    {
      before: [
        { ...before[0], flags: [{ kind: 'freeze', at: 0, end: 2 }] },
        before[1],
      ],
    },
  ]) {
    data = { ...page, ...override }
    await assert.rejects(get, APIError)
  }
})
test('comparison assembly refuses an unbound or duplicate placement before POST', async (t) => {
  let count = 0
  t.mock.method(globalThis, 'fetch', async () => {
    count++
    throw Error('not expected')
  })
  for (const keep of [[id(2)], [id(1), id(1)], [id(3)]]) {
    await assert.rejects(
      director.assemble(
        pid,
        detail.mission,
        [{ shoot_id: id(5), variant: 0 }],
        { comparison: page.proof, keep },
      ),
      APIError,
    )
  }
  assert.equal(count, 0)
})
