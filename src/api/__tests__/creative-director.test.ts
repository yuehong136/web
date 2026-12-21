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

test('planner accepts only the exact midframe sequence and both warnings for unpriced metering', async (t) => {
  const request: ProjectBrief = {
    goal: 'Compare the framing',
    model_id: mid,
    scope: { ...input.scope, fields: ['frames'] },
  }
  const sample = {
    ...offer,
    budget: { ...budget, calls: 1, metered: true, unpriced: 1, unknown: true },
    cost: { ...offer.cost, calls: 1, basis: 'metered', currency: 'USD' },
    model: {
      id: mid,
      name: 'Planner',
      instance: 'Editor',
      provider: 'Example',
    },
    context: {
      ...offer.context,
      slots: offer.context.slots.map((s, i) => ({
        ...s,
        frames: 72 + i,
        image: i + 1,
        sampled_frame: 35 + i,
      })),
    },
    stills: ['/9j/AAAA', '/9j/BBBB'],
  }
  let response: unknown = sample
  t.mock.method(globalThis, 'fetch', async () => reply(response))
  assert.deepEqual((await director.quote(pid, request)).stills, sample.stills)
  for (const bad of [
    { sampled_frame: 36 },
    { sampled_frame: undefined },
    { image: 2 },
    { frames: 0 },
  ]) {
    const [first, second] = sample.context.slots
    response = {
      ...sample,
      context: { ...sample.context, slots: [{ ...first, ...bad }, second] },
    }
    await assert.rejects(director.quote(pid, request), APIError)
  }
  for (const bad of [
    { metered: false },
    { unknown: false },
    { usd_micros: 5 },
    { unpriced: 0 },
  ]) {
    response = { ...sample, budget: { ...sample.budget, ...bad } }
    await assert.rejects(director.quote(pid, request), APIError)
  }
  response = {
    ...offer,
    context: {
      ...offer.context,
      slots: offer.context.slots.map((s) => ({ ...s, sampled_frame: 0 })),
    },
  }
  await assert.rejects(director.quote(pid, input), APIError)
})

test('paused trials reconcile currencies, missing prices and model routes against pending steps only', () => {
  const targets = [target, reference, key]
  const steps = targets.map((target_id, i) => ({
    target_id,
    source: 'relight',
    state: i === 0 ? 'complete' : 'pending',
    shoot_id: id(String(7 + i)),
    previous: i === 0,
    cost: {
      calls: 1,
      currency: i === 1 ? 'CNY' : 'USD',
      amount_micros: [2700, 1100, null][i],
      basis: i === 2 ? 'metered' : 'estimate',
      source: null,
    },
  }))
  const total = {
    usd_micros: 2700,
    cny_micros: 1100,
    calls: 3,
    unpriced: 1,
    previous: true,
    unknown: true,
    metered: true,
  }
  const routes = steps.slice(1).map(({ shoot_id }) => ({
    shoot_id,
    name: 'Look',
    instance: 'Editor',
    provider: 'Example',
    seconds: 0,
  }))
  const remaining = {
    proof: auth.proof,
    expires: offer.expires,
    routes,
    budget: { ...total, calls: 2, usd_micros: 0, previous: false },
  }
  const batch = {
    ...card,
    kind: 'batch',
    state: 'paused',
    parent_id: id('a'),
    scope: { ...input.scope, image_id: id('b'), targets, references: [] },
    budget: total,
    options: [],
    proposal: null,
    steps,
    remaining,
    draft: {
      steps: steps.map(({ target_id, source }) => ({
        ...decision,
        target_id,
        source,
        value: 'Dawn',
        controls: { ...decision.controls, strength: 100 },
      })),
    },
  }
  assert.ok(projectMission.parse(batch))
  for (const bad of [
    { budget: { ...total, unknown: false } },
    { budget: { ...total, usd_micros: 1100, cny_micros: 2700 } },
    { remaining: { ...remaining, budget: total } },
    { remaining: { ...remaining, routes: [routes[0], routes[0]] } },
    {
      remaining: {
        ...remaining,
        routes: [{ ...routes[0], shoot_id: steps[0].shoot_id }, routes[1]],
      },
    },
    {
      remaining: {
        ...remaining,
        budget: { ...remaining.budget, previous: true },
      },
    },
    { state: 'complete' },
  ])
    assert.equal(projectMission.safeParse({ ...batch, ...bad }).success, false)
})
