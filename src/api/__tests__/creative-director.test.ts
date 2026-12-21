import assert from 'node:assert/strict'
import test from 'node:test'
import { APIError } from '@/api/client'
import { director } from '@/api/creative-director'
import {
  projectBrief,
  projectDraft,
  projectMission,
  missionDetail,
  type ProjectBrief,
} from '@/api/creative-missions'

const id = (v: string) => v.repeat(32)
const pid = id('1'),
  rid = id('2'),
  target = id('3'),
  reference = id('4'),
  key = id('5'),
  mid = id('6')
const input: ProjectBrief = {
  goal: '',
  model_id: null,
  scope: {
    revision_id: rid,
    targets: [target],
    references: [reference],
    skills: [],
    fields: [],
    image_id: null,
    video_id: null,
    previous_id: null,
    language: 'zh',
  },
}
const auth = {
  proof: 'b'.repeat(64),
  calls: 0,
  usd_micros: 0,
  cny_micros: 0,
  unpriced: 0,
  accept_metered: false,
  accept_unknown: false,
  acknowledge_previous: false,
}
const budget = {
  calls: 0,
  usd_micros: 0,
  cny_micros: 0,
  unpriced: 0,
  metered: false,
  unknown: false,
  previous: false,
}
const decision = {
  target_id: target,
  source: 'push',
  controls: { strength: 92, mirror: false, reverse: false },
  value: '',
}
const offer = {
  model: null,
  proof: auth.proof,
  budget,
  expires: 1820000000,
  cost: {
    calls: 0,
    amount_micros: null,
    currency: null,
    source: null,
    basis: 'local',
  },
  context: {
    language: 'zh',
    fps: 24,
    options: [],
    slots: [
      {
        slot: 1,
        editable: true,
        kind: 'clip',
        name: 'Coast',
        options: [1],
        format: 'wide',
      },
      {
        slot: 2,
        editable: false,
        kind: 'clip',
        name: 'Sea',
        options: [],
        format: 'wide',
      },
    ],
  },
  stills: [],
}
const time = '2026-12-21T00:58:02Z'
const card = {
  id: mid,
  kind: 'plan',
  state: 'ready',
  revision_id: rid,
  parent_id: null,
  model: null,
  created_at: time,
  updated_at: time,
  title: '',
  error: null,
  usage: null,
  budget,
  epoch: 0,
  sent: false,
  scope: input.scope,
  options: [
    {
      id: 'push',
      title: null,
      number: 1,
      series_id: null,
      tool: 'camera/1',
      targets: [target],
      recipe: {
        tool: 'camera/1',
        points: [
          { at: 0, x: 500, y: 500, zoom: 100 },
          { at: 10000, x: 500, y: 500, zoom: 130 },
        ],
      },
    },
  ],
  proposal: {
    title: 'Arc',
    overview: 'In',
    attention: [],
    beats: [{ ...decision, reason: 'Closer' }],
  },
  steps: [],
  remaining: null,
  draft: null,
}
const reply = (data: unknown) =>
  new Response(JSON.stringify({ code: 0, message: '', data }), {
    headers: { 'Content-Type': 'application/json' },
  })

test('project agent scopes keep read-only references, edit slots and permissions distinct', () => {
  assert.ok(projectMission.parse(card))
  assert.ok(projectBrief.parse(input))
  assert.ok(projectDraft.parse({ steps: [decision] }))
  for (const bad of [
    { goal: 'send me' },
    { scope: { ...input.scope, targets: [reference] } },
    { scope: { ...input.scope, fields: ['frames'] } },
    { model_id: key },
    { run: true },
  ]) {
    assert.equal(projectBrief.safeParse({ ...input, ...bad }).success, false)
  }
  for (const change of [
    { target_id: reference },
    { source: 'animate' },
    { url: 'anything' },
  ]) {
    assert.equal(
      projectMission.safeParse({
        ...card,
        proposal: {
          ...card.proposal,
          beats: [{ ...decision, reason: 'Open', ...change }],
        },
      }).success,
      false,
    )
  }
  assert.equal(
    projectDraft.safeParse({ steps: [decision, decision] }).success,
    false,
  )
})

test('preview posts without an approval, only the confirmed request carries its key and budget', async (t) => {
  const requests: { path: string; headers: Headers; body: unknown }[] = []
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    const path = new URL(url).pathname
    requests.push({
      path,
      headers: new Headers(init.headers),
      body: JSON.parse(String(init.body)),
    })
    return reply(path.endsWith('/quote') ? offer : card)
  })
  const proposal = await director.quote(pid, input)
  assert.equal(
    (await director.plan(pid, input, proposal.expires, auth, key)).id,
    mid,
  )
  assert.ok(requests[0].path.endsWith('/projects/' + pid + '/missions/quote'))
  assert.equal(requests[0].headers.get('Idempotency-Key'), null)
  assert.deepEqual(requests[0].body, input)
  assert.deepEqual(requests[1].body, {
    brief: input,
    expires: offer.expires,
    consent: auth,
  })
  assert.equal(requests[1].headers.get('Idempotency-Key'), key)
  assert.equal(requests[1].headers.get('If-Match'), '"' + rid + '"')
  await assert.rejects(director.detail(pid, '../other'), APIError)
  assert.equal(requests.length, 2)
})

test('unexpected disclosures, different receipts and substituted scopes are rejected', async (t) => {
  const context = offer.context
  let response: unknown = {
    ...offer,
    context: {
      ...context,
      slots: context.slots.map((s) => ({ ...s, note: 'unrequested' })),
    },
  }
  t.mock.method(globalThis, 'fetch', async () => reply(response))
  await assert.rejects(director.quote(pid, input), APIError)
  response = { ...offer, stills: ['/9j/abcd'] }
  await assert.rejects(director.quote(pid, input), APIError)
  response = { ...card, scope: { ...input.scope, references: [] } }
  await assert.rejects(
    director.plan(pid, input, offer.expires, auth, key),
    APIError,
  )
  response = { mission: card, shoots: [], assets: [] }
  await assert.rejects(director.detail(pid, key), APIError)
})

test('prior comparisons cannot introduce undisclosed slots or a different lineage', () => {
  const mission = {
    ...card,
    parent_id: key,
    scope: { ...input.scope, previous_id: key },
  }
  const baseline = card.proposal.beats
  const detail = { mission, baseline, shoots: [], assets: [] }
  assert.equal(missionDetail.safeParse(detail).success, true)
  for (const change of [
    { mission: card },
    { mission: { ...mission, parent_id: pid } },
    { baseline: [...baseline, ...baseline] },
    { baseline: [{ ...baseline[0], target_id: reference }] },
  ])
    assert.equal(
      missionDetail.safeParse({ ...detail, ...change }).success,
      false,
    )
})
