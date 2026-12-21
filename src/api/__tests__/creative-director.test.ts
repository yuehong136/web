import assert from 'node:assert/strict'
import test from 'node:test'
import { APIError } from '@/api/client'
import { type Cut } from '@/api/creative-document'
import { checked, findings } from '@/api/creative-evidence'
import { continuityIndex } from '@/api/creative-continuity'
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

test('an arc pins the exact selected midpoint, a review commits to consecutive candidate evidence', async (t) => {
  const document = {
    clips: [
      { id: target, frames: 9 },
      { id: reference, frames: 72 },
    ],
  } as Cut
  const arc = { pace: 'rise' as const, auto_trial: true, samples: [reference] }
  const brief: ProjectBrief = {
    ...input,
    goal: 'Direction',
    model_id: mid,
    scope: { ...input.scope, arc, fields: ['frames'] },
  }
  const frame = '/9j/AAAA'
  const [first, last] = offer.context.slots
  const one = { ...first, frames: 9, start: 0 }
  const two = { ...last, frames: 72, start: 9, image: 1, sampled_frame: 35 }
  const sequence = {
    pace: 'rise',
    groups: [
      { scene: 1, gap: 0, editable: true, slots: [1] },
      { scene: 2, gap: 3, editable: false, slots: [2] },
    ],
  }
  const proposal = {
    ...offer,
    model: { id: mid, name: 'Director', provider: 'P', instance: 'I' },
    budget: { ...budget, calls: 1, metered: true, unpriced: 1, unknown: true },
    cost: { ...offer.cost, calls: 1, basis: 'metered' },
    context: { ...offer.context, sequence, slots: [one, two] },
    stills: [frame],
  }
  let response: unknown = proposal
  t.mock.method(globalThis, 'fetch', async () => reply(response))
  assert.equal((await director.quote(pid, brief, document)).stills.length, 1)
  for (const slots of [
    [
      { ...one, image: 1, sampled_frame: 4 },
      { ...last, frames: 72 },
    ],
    [{ ...one, evidence: [{ image: 1, frame: 0 }] }, two],
    [one, { ...two, frames: 73, sampled_frame: 36 }],
  ]) {
    response = { ...proposal, context: { ...proposal.context, slots } }
    await assert.rejects(director.quote(pid, brief, document), APIError)
  }
  for (const change of [
    { image_id: mid },
    { video_id: mid },
    { arc: { ...arc, samples: [key] } },
    { fields: [] },
    { inspect_id: key },
  ]) {
    assert.equal(
      projectBrief.safeParse({ ...brief, scope: { ...brief.scope, ...change } })
        .success,
      false,
    )
  }
  const review: ProjectBrief = {
    ...brief,
    scope: {
      ...input.scope,
      fields: ['frames'],
      inspect_id: key,
      references: [],
    },
  }
  const source = { ...one, image: 1, sampled_frame: 4 }
  for (const evidence of [
    [
      { image: 2, frame: 0 },
      { image: 3, frame: 4 },
      { image: 4, frame: 8 },
    ],
    [
      { image: 2, frame: 0 },
      { image: 3, frame: 3 },
      { image: 4, frame: 8 },
    ],
    [
      { image: 2, frame: 0 },
      { image: 3, frame: 4 },
      { image: 5, frame: 8 },
    ],
  ]) {
    response = {
      ...proposal,
      stills: Array(4).fill(frame),
      context: {
        ...offer.context,
        sequence: { pace: 'check', groups: sequence.groups.slice(0, 1) },
        slots: [{ ...source, evidence }],
      },
    }
    const call = director.quote(pid, review, document)
    if (evidence[1].frame === 4 && evidence[2].image === 4)
      assert.equal((await call).stills.length, 4)
    else await assert.rejects(call, APIError)
  }
})

test('a visual finding must cite its own take and an inspection cannot flag frames outside the clip', () => {
  const sha256 = 'a'.repeat(64)
  const stamp = {
    asset_id: mid,
    shoot_id: key,
    target_id: target,
    variant: 0,
    digest: sha256,
    proxy_digest: sha256,
  }
  const report = {
    ...stamp,
    status: 'checked',
    frames: 2,
    expected: 2,
    flags: [{ kind: 'flash', at: 1, end: 2 }],
    curve: [35, 240],
  }
  assert.ok(checked.parse(report))
  assert.equal(
    checked.safeParse({ ...report, flags: [{ kind: 'black', at: 1, end: 3 }] })
      .success,
    false,
  )
  const finding = {
    ...stamp,
    samples: [
      { image: 1, frame: 12, sha256 },
      { image: 2, frame: 0, sha256 },
    ],
    subject: 'clear',
    framing: 'unknown',
    continuity: 'watch',
    verdict: 'watch',
    observation: 'Horizon',
    recommendation: 'Compare',
    evidence: [1, 2],
  }
  assert.ok(findings.parse([finding]))
  for (const change of [
    { evidence: [1] },
    { evidence: [2, 3] },
    { verdict: 'clear' },
  ]) {
    assert.equal(findings.safeParse([{ ...finding, ...change }]).success, false)
  }
})

test('the long-cut index cannot skip a placement or attribute a pin to the wrong scene', () => {
  const map = {
    revision_id: rid,
    blocks: ['locked', null],
    groups: [
      { id: key, scripted: true, index: 0, stop: 1, start: 0, end: 23 },
      { id: mid, scripted: true, index: 1, stop: 2, start: 23, end: 30 },
    ],
  }
  const part = {
    index: 0,
    scene: 0,
    gap: 0,
    status: 'current',
    version: pid,
    change: false,
  }
  const value = { ...map, threads: [{ role_id: target, uses: [part] }] }
  assert.ok(continuityIndex.parse(value))
  for (const options of [
    { blocks: [null] },
    { groups: map.groups.slice(1) },
    { threads: [{ role_id: target, uses: [{ ...part, scene: 1 }] }] },
  ]) {
    assert.equal(
      continuityIndex.safeParse({ ...value, ...options }).success,
      false,
    )
  }
})

test('a pinned camera works locally, a document requires a model and every selected file must be disclosed', async (t) => {
  const use = {
    pin: {
      provider: 'studio' as const,
      space_id: 'builtin',
      skill_id: 'push',
      version: '1',
      version_id: 'push',
      digest: 'a'.repeat(64),
    },
    files: [],
    implicit: false,
  }
  const scope = { ...input.scope, methods: { host: 'chat', uses: [use] } }
  const local = projectBrief.parse({ ...input, scope })
  assert.equal(
    projectBrief.safeParse({
      ...input,
      scope: { ...scope, image_id: key },
      goal: 'test',
      model_id: key,
    }).success,
    false,
  )
  const rule = {
    ...use,
    pin: {
      ...use.pin,
      provider: 'core',
      space_id: target,
      skill_id: reference,
      version_id: mid,
    },
    files: ['references/brief.md'],
  }
  const docs = { ...scope, methods: { host: 'studio', uses: [rule] } }
  assert.equal(projectBrief.safeParse({ ...input, scope: docs }).success, false)
  assert.ok(projectBrief.parse({ scope: docs, goal: 'test', model_id: key }))
  const cam = { name: 'push', version: '1', operation: card.options[0].recipe }
  let data: unknown = offer
  t.mock.method(globalThis, 'fetch', async () => reply(data))
  await assert.rejects(director.quote(pid, local), APIError)
  data = { ...offer, context: { ...offer.context, methods: [cam] } }
  assert.ok(await director.quote(pid, local))
  await assert.rejects(director.quote(pid, input), APIError)
  data = {
    ...offer,
    context: { ...offer.context, methods: [{ ...cam, version: '2' }] },
  }
  await assert.rejects(director.quote(pid, local), APIError)
})

test('a lost response is looked up by its request id without resubmitting the plan', async (t) => {
  const calls: { path: string; body: unknown }[] = []
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    const path = new URL(url).pathname
    calls.push({ path, body: JSON.parse(String(init.body)) })
    return reply({ mission_id: calls.length === 1 ? null : mid })
  })
  assert.equal(await director.receipt(pid, rid, key), null)
  assert.equal(await director.receipt(pid, rid, key), mid)
  await assert.rejects(director.receipt(pid, rid, 'wrong'))
  assert.equal(calls.length, 2)
  for (const c of calls) {
    assert.ok(c.path.endsWith('/missions/receipt'))
    assert.deepEqual(c.body, { branch_id: rid, request_id: key })
  }
})
