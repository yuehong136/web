import test from 'node:test'
import assert from 'node:assert/strict'
import { APIError } from '@/api/client'
import {
  imageLayouts as api,
  type LayoutDraft,
  type BackgroundQuote,
} from '@/api/image-layouts'

const work = '1'.repeat(32)
const base = '2'.repeat(32)
const id = '3'.repeat(32)
const request = '4'.repeat(32)
const digest = '9'.repeat(64)
const now = '2026-12-19T15:40:00Z'
const path = '/api/v1/image-artworks/' + work
const root = path + '/drafts/' + id
const draft: LayoutDraft = {
  id,
  base_version_id: base,
  revision: 7,
  updated_at: now,
  candidate: null,
  state: {
    locked: [],
    headline_id: null,
    output: null,
    boards: (['square', 'wide', 'story'] as const).map((name) => ({
      id: name,
      selected: name !== 'wide',
      fit: 'cover',
      title: null,
      focus_x: 0.5,
      focus_y: 0.5,
      color: '#ffffff',
      positions: [],
    })),
  },
}
const input = { model_id: 'b'.repeat(32), prompt: 'sensitive studio direction' }
const offer: BackgroundQuote = {
  ...input,
  plan_id: 'd'.repeat(32),
  plan_digest: digest,
  expires_at: now,
  model_name: 'example',
  provider: 'OpenAI',
  revision: 7,
  board_ids: ['square', 'story'],
  provider_calls: 1,
  billable_image_limit: 1,
  sent_images: 0,
  quote_kind: 'metered',
  params: { size: '1024x1024', output_format: 'png', quality: 'low', n: 1 },
  estimated_cost_usd: null,
  estimated_cost_cny: null,
}
function reply(data: unknown) {
  return Response.json({ code: 0, data, message: 'success' })
}
const rejected = (error: unknown) =>
  error instanceof APIError && error.status === 502

test('draft reads and conditional writes are owner-scoped and never send the document in the URL', async (t) => {
  const tasks: string[] = []
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    const target = new URL(String(url))
    tasks.push(init.method + ' ' + target.pathname)
    assert.equal(init.cache, 'no-store')
    assert.equal(target.search, '')
    if (
      init.method === 'PATCH' ||
      init.method === 'DELETE' ||
      target.pathname.endsWith('candidate')
    ) {
      assert.equal(
        new Headers(init.headers).get('If-Match'),
        '"draft-' + id + '-7"',
      )
    }
    if (init.method === 'PATCH')
      assert.deepEqual(JSON.parse(String(init.body)), { state: draft.state })
    return reply(init.method === 'DELETE' ? true : draft)
  })
  await api.create(work, base, draft.state, request, false)
  await api.get(work, base, id)
  await api.save(work, draft, draft.state)
  await api.decide(
    work,
    {
      ...draft,
      candidate: {
        id: base,
        batch_id: work,
        state: 'succeeded',
        stale: false,
        accepted: false,
        provider: null,
        model_name: null,
      },
    },
    'review',
  )
  await api.remove(work, draft)
  await assert.rejects(api.get(work, base, '../private'), rejected)
  assert.deepEqual(tasks, [
    'POST ' + path + '/drafts',
    'GET ' + root,
    'PATCH ' + root,
    'POST ' + root + '/candidate',
    'DELETE ' + root,
  ])
})
test('refuses detached responses and unapproved paid scope', async (t) => {
  const replies = [
    { ...draft, base_version_id: work },
    { ...draft, id: base },
    { ...offer, provider_calls: 2 },
    { ...offer, sent_images: 1 },
    { ...offer, board_ids: ['wide'] },
    { ...offer, params: { ...offer.params, n: 3 } },
    offer,
  ]
  t.mock.method(globalThis, 'fetch', async () => reply(replies.shift()))
  await assert.rejects(api.get(work, base, id), rejected)
  await assert.rejects(api.get(work, base, id), rejected)
  for (let n = 0; n < 4; n++)
    await assert.rejects(api.quote(work, draft, input), rejected)
  assert.equal((await api.quote(work, draft, input)).estimated_cost_usd, null)
  assert.equal(replies.length, 0)
})
test('approval binds exactly one explicit request and no image, source or token fields', async (t) => {
  const calls = t.mock.method(
    globalThis,
    'fetch',
    async (url: string, init: RequestInit) => {
      assert.equal(new URL(String(url)).pathname, root + '/background-runs')
      assert.ok(!String(url).includes(input.prompt))
      assert.deepEqual(JSON.parse(String(init.body)), {
        ...input,
        revision: 7,
        request_id: request,
        plan_id: offer.plan_id,
        plan_digest: digest,
        max_calls: 1,
        confirm_unpriced: true,
      })
      return reply({ batch_id: request })
    },
  )
  await assert.rejects(
    api.approve(work, { ...draft, revision: 8 }, input, offer, request),
    rejected,
  )
  await api.approve(work, draft, input, offer, request)
  assert.equal(calls.mock.callCount(), 1)
})
test('rejects a foreign, paid or invalid preview and binds version ids to selected boards', async (t) => {
  const result = {
    artwork_id: work,
    base_version_id: base,
    draft_id: id,
    revision: 7,
    boards: { square: base, story: request },
    version_ids: [base, request],
    background_batch_id: null,
  }
  const proof = {
    revision: 7,
    plan_digest: digest,
    can_publish: true,
    provider_calls: 0,
    estimated_cost_usd: 0,
    deliverables: 2,
    boards: draft.state.boards.map((board) => ({
      ...board,
      width: 1080,
      height: 1080,
      png: 'iVBORw0KGgoAAA==',
      warnings: [],
      error: null,
    })),
  }
  const bad = {
    ...proof,
    boards: proof.boards.map((board) => ({
      ...board,
      png: 'data:image/svg+xml,invalid',
    })),
  }
  const replies = [
    bad,
    { ...proof, revision: 6 },
    { ...proof, provider_calls: 1 },
    { ...proof, delivery: { ...result, draft_id: base } },
    { ...proof, delivery: { ...result, background_batch_id: base } },
    {
      ...proof,
      delivery: { ...result, boards: { square: request, story: base } },
    },
    { ...proof, delivery: result },
    { ...result, boards: { wide: base, story: request } },
    result,
  ]
  t.mock.method(globalThis, 'fetch', async () => reply(replies.shift()))
  for (let n = 0; n < 6; n++)
    await assert.rejects(api.proof(work, draft), rejected)
  const review = await api.proof(work, draft)
  assert.deepEqual(review.delivery, result)
  await assert.rejects(api.derive(work, draft, review, request), rejected)
  assert.deepEqual(await api.derive(work, draft, review, request), result)
  assert.equal(replies.length, 0)
})
test('only a private binary pack is accepted on download', async (t) => {
  const body = new Uint8Array([80, 75, 3, 4])
  const replies = [
    new Response(body, { headers: { 'Content-Type': 'text/html' } }),
    new Response(body, { headers: { 'Content-Type': 'application/zip' } }),
  ]
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    assert.equal(new URL(String(url)).pathname, path + '/export-packs')
    assert.equal(init.redirect, 'error')
    assert.deepEqual(JSON.parse(String(init.body)), { version_ids: [base, id] })
    return replies.shift()
  })
  await assert.rejects(api.pack(work, [base, id]), rejected)
  assert.equal((await api.pack(work, [base, id])).size, 4)
})

test('template creation binds a draft revision and application verifies its immutable parent and template', async (t) => {
  const caption = {
    value: 'July',
    font_key: 'sans_zh',
    size_px: 48,
    line_height_px: 64,
    color: '#121212',
    align: 'left' as const,
  }
  const design = {
    name: 'Field test',
    fields: [{ caption, role: 'date' as const, movable: true }],
    protected_ids: [],
  }
  const template = {
    id: request,
    name: design.name,
    created_at: now,
    base_version_id: base,
    source_revision: 7,
    fields: ['date' as const],
    protected_count: 0,
    has_background: false,
  }
  const binding = {
    id: request,
    name: template.name,
    engine: 'template-1',
    schema_version: 1,
    fields: [
      {
        ...design.fields[0],
        added: true,
        layer_id: id,
        overrides: { wide: 'Aug' },
      },
    ],
    boxes: { square: {}, wide: {}, story: {} },
    protected_ids: [],
  }
  const instance = { ...draft, state: { ...draft.state, template: binding } }
  const responses = [
    { items: [template] },
    template,
    { ...template, source_revision: 8 },
    instance,
    draft,
    { ...instance, base_version_id: work },
    {
      ...instance,
      state: { ...instance.state, template: { ...binding, id: work } },
    },
    true,
  ]
  const calls: {
    method?: string
    path: string
    body?: unknown
    token: string | null
  }[] = []
  t.mock.method(globalThis, 'fetch', async (url: URL, init: RequestInit) => {
    calls.push({
      method: init.method,
      path: new URL(String(url)).pathname,
      body: init.body ? JSON.parse(String(init.body)) : undefined,
      token: new Headers(init.headers).get('Idempotency-Key'),
    })
    assert.equal(new URL(String(url)).search, '')
    return reply(responses.shift())
  })
  assert.deepEqual(await api.templates(work), [template])
  assert.deepEqual(await api.freeze(work, draft, design, request), template)
  await assert.rejects(api.freeze(work, draft, design, request), rejected)
  assert.deepEqual(await api.applyTemplate(work, template, request), instance)
  for (let i = 0; i < 3; i++)
    await assert.rejects(api.applyTemplate(work, template, request), rejected)
  await assert.rejects(api.deleteTemplate(work, '../other', request), rejected)
  await api.deleteTemplate(work, request, request)
  assert.deepEqual(calls[1].body, {
    ...design,
    request_id: request,
    draft_id: id,
    revision: 7,
  })
  assert.deepEqual(calls[3].body, {
    request_id: request,
    base_version_id: base,
  })
  assert.equal(calls[3].path, path + '/templates/' + request + '/drafts')
  assert.equal(calls[7].token, request)
  assert.equal(calls[7].method, 'DELETE')
  assert.equal(responses.length, 0)
})
