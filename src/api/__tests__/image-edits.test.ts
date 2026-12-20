import assert from 'node:assert/strict'
import test from 'node:test'
import { APIError } from '@/api/client'
import {
  imageEdits as api,
  type EditDraft,
  type EditPlan,
  type EditItem,
} from '@/api/image-edits'

const work = 'a'.repeat(32)
const base = 'b'.repeat(32)
const file = 'c'.repeat(32)
const model = 'd'.repeat(32)
const key = 'e'.repeat(32)
const task = 'f'.repeat(32)
const request = '1'.repeat(32)
const itemId = '2'.repeat(32)
const stamp = '2026-12-20T12:00:00+08:00'
const root = '/api/v1/image-artworks/' + work + '/edits'
const draft: EditDraft = {
  id: key,
  revision: 3,
  artwork_id: work,
  base_version_id: base,
  updated_at: stamp,
  files: { [base]: file },
  items: [],
  state: {
    model_id: model,
    tasks: [
      {
        id: task,
        mode: 'guide',
        feather_px: 0,
        prompt: 'test-only',
        version_id: base,
        marks: [
          {
            kind: 'pin',
            points: [{ x: 4200, y: 3100 }],
            width: 800,
            note: 'red',
          },
        ],
      },
    ],
  },
}
const previous: EditItem = {
  id: itemId,
  run_id: '3'.repeat(32),
  task_id: task,
  version_id: base,
  batch_id: '4'.repeat(32),
  state: 'unknown',
  file_id: null,
  accepted_version_id: null,
  revision: 3,
  stale: false,
  error_code: 'outcome_unknown',
  model_name: 'example',
  created_at: stamp,
  original: null,
}
const plan: EditPlan = {
  revision: 3,
  provider: 'OpenAI',
  model_name: 'example',
  model_id: model,
  provider_calls: 1,
  sent_images: 1,
  billable_image_limit: 1,
  plan_id: '5'.repeat(32),
  plan_digest: '6'.repeat(64),
  expires_at: stamp,
  items: [
    {
      task_id: task,
      version_id: base,
      method: 'markup',
      mark_count: 1,
      feather_px: 0,
      selected_pixels: null,
      size: [1024, 1024],
      target: [1024, 1024],
      overlap: false,
      unknown_retry: false,
      quote_kind: 'metered',
      estimated_cost_usd: null,
      estimated_cost_cny: null,
      params: { n: 1, quality: 'low', size: '1024x1024', output_format: 'png' },
      preview: 'iVBORw0KGgoABC==',
    },
  ],
}
function reply(data: unknown) {
  return Response.json({ code: 0, message: 'success', data })
}
const invalid = (e: unknown) =>
  e instanceof APIError && e.code === 'INVALID_EDITS'
test('uses a revision guard for draft writes and no-store reads scoped to one base', async (t) => {
  const calls: string[] = []
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    const target = new URL(url)
    calls.push(init.method + ' ' + target.pathname)
    assert.equal(init.cache, 'no-store')
    assert.equal(init.redirect, 'error')
    if (init.method === 'GET' && target.pathname === root) {
      assert.equal(target.searchParams.get('base_version_id'), base)
      return reply({ items: [draft] })
    }
    assert.equal(target.search, '')
    if (init.method === 'PATCH' || init.method === 'DELETE') {
      assert.equal(
        new Headers(init.headers).get('if-match'),
        '"edits-' + key + '-3"',
      )
    }
    if (init.method === 'POST')
      assert.deepEqual(JSON.parse(String(init.body)), {
        request_id: request,
        base_version_id: base,
        state: draft.state,
        fork: false,
      })
    if (init.method === 'PATCH')
      assert.deepEqual(JSON.parse(String(init.body)), { state: draft.state })
    return reply(init.method === 'DELETE' ? true : draft)
  })
  await api.list(work, base)
  await api.get(work, base, key)
  await api.create(work, base, draft.state, request, false)
  await api.save(draft, draft.state)
  await api.remove(draft)
  assert.deepEqual(calls, [
    'GET ' + root,
    'GET ' + root + '/' + key,
    'POST ' + root,
    'PATCH ' + root + '/' + key,
    'DELETE ' + root + '/' + key,
  ])
})
test('rejects a mismatched source, an unscoped trial or a malformed direction before canvas display', async (t) => {
  let data: unknown
  t.mock.method(globalThis, 'fetch', async () => reply(data))
  for (const changed of [
    { base_version_id: file },
    { artwork_id: file },
    { files: {} },
    {
      state: {
        ...draft.state,
        tasks: [{ ...draft.state.tasks[0], feather_px: 1 }],
      },
    },
    { id: file },
    { items: [{ ...previous, version_id: file }] },
    { items: [{ ...previous, state: 'ready' }] },
    { items: [{ ...previous, file_id: file }] },
    { items: [previous, previous] },
    { state: { model_id: model, tasks: Array(2).fill(draft.state.tasks[0]) } },
    {
      state: {
        model_id: model,
        tasks: [
          {
            ...draft.state.tasks[0],
            marks: [{ ...draft.state.tasks[0].marks[0], kind: 'arrow' }],
          },
        ],
      },
    },
  ]) {
    data = { ...draft, ...changed }
    await assert.rejects(api.get(work, base, key), invalid)
  }
  await assert.rejects(api.get(work, base, '../../outside'), invalid)
})
test('ties every row of a quote to the selected task, method and count', async (t) => {
  let data: unknown
  t.mock.method(globalThis, 'fetch', async () => reply(data))
  for (const changed of [
    { model_id: file },
    { revision: 4 },
    { provider_calls: 2 },
    { sent_images: 0 },
    { billable_image_limit: 2 },
    { items: [] },
    ...[
      { mark_count: 0 },
      { feather_px: 1 },
      { selected_pixels: 42 },
      { method: 'whole' },
      { version_id: file },
      { task_id: file },
      { target: [1920, 1080] },
      { unknown_retry: true },
      { quote_kind: 'per_image' },
      { preview: 'https://example.invalid' },
    ].map((patch) => ({ items: [{ ...plan.items[0], ...patch }] })),
  ]) {
    data = { ...plan, ...changed }
    await assert.rejects(api.plan(draft, [task]), invalid)
  }
})
test('forwards only approved ids and counts and requires all three consents on an uncertain retry', async (t) => {
  const old = { ...draft, items: [previous] }
  const retry = {
    ...plan,
    items: [{ ...plan.items[0], unknown_retry: true, overlap: true }],
  }
  const ack = {
    confirm_overlap: true,
    confirm_unknown: true,
    confirm_unpriced: true,
  }
  const keys = {
    revision: draft.revision,
    targets: [{ task_id: task, previous_id: itemId }],
  }
  let paid = 0
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    const payload = JSON.parse(String(init.body))
    if (String(url).endsWith('/plans')) {
      assert.deepEqual(payload, keys)
      return reply(retry)
    }
    paid++
    assert.deepEqual(payload, {
      ...keys,
      ...ack,
      request_id: request,
      max_calls: 1,
      plan_id: plan.plan_id,
      plan_digest: plan.plan_digest,
    })
    return reply({
      draft_id: key,
      revision: draft.revision,
      run_id: request,
      items: [{ id: file, task_id: task }],
    })
  })
  const offer = await api.plan(old, [task])
  for (const name of Object.keys(ack))
    await assert.rejects(
      api.run(old, offer, { ...ack, [name]: false }, request),
      invalid,
    )
  await assert.rejects(
    api.run({ ...old, revision: 4 }, offer, ack, request),
    invalid,
  )
  assert.equal(paid, 0)
  await api.run(old, offer, ack, request)
  assert.equal(paid, 1)
})
test('validates decisions and never accepts a second branch in a single-item receipt', async (t) => {
  const data = {
    draft_id: key,
    decision: 'accept',
    item_ids: [itemId],
    version_ids: [file],
  }
  let response: unknown = data
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    assert.equal(new URL(url).pathname, root + '/' + key + '/decisions')
    assert.deepEqual(JSON.parse(String(init.body)), {
      item_ids: [itemId],
      decision: 'accept',
      accept_original: true,
      revision: 3,
      request_id: request,
    })
    return reply(response)
  })
  assert.deepEqual(
    await api.decide(draft, 'accept', [itemId], true, request),
    data,
  )
  response = { ...data, version_ids: [file, base] }
  await assert.rejects(
    api.decide(draft, 'accept', [itemId], true, request),
    invalid,
  )
})

test('reads private edit usage for the requested draft without conflating an unpriced request with zero', async (t) => {
  const good = {
    draft_id: key,
    requests: 3,
    successful: 2,
    generated_images: 2,
    cost_usd: 0.013,
    unknown_costs: 1,
  }
  let data: unknown = good
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    assert.equal(new URL(url).pathname, root + '/' + key + '/usage')
    assert.equal(init.cache, 'no-store')
    return reply(data)
  })
  assert.deepEqual(await api.usage(work, key), good)
  for (const patch of [
    { draft_id: itemId },
    { unknown_costs: 4 },
    { unknown_costs: 3 },
    { cost_usd: null },
  ]) {
    data = { ...good, ...patch }
    await assert.rejects(api.usage(work, key), invalid)
  }
})
