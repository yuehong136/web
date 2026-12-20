import assert from 'node:assert/strict'
import test from 'node:test'
import { APIError } from '@/api/client'
import {
  imageGenerations,
  isImagePending,
  type ImageBatch,
  type ImageRequest,
} from '@/api/image-generations'

const request: ImageRequest = {
  request_id: 'a-batch-id',
  model_id: 'a'.repeat(32),
  source: 'chat',
  chat_id: 'b'.repeat(32),
  session_id: 'f'.repeat(32),
  prompt: 'red kite',
  image_ids: ['c'.repeat(32)],
  mask_file_id: 'd'.repeat(32),
  params: { n: 1 },
}

const queued: ImageBatch = {
  ...request,
  id: 'e'.repeat(32),
  model_name: 'image',
  provider: 'OpenAI',
  chat_id: request.chat_id!,
  session_id: request.session_id!,
  image_ids: request.image_ids!,
  mask_file_id: request.mask_file_id!,
  params: request.params!,
  state: 'queued',
  saved: false,
  created_at: '2026-12-17T11:06:41.000000+00:00',
  error_code: null,
  images: [],
}
const image = {
  id: '7'.repeat(32),
  url: `/api/v1/documents/runtime/${'7'.repeat(32)}/image`,
  name: 'image-1.png',
  mime_type: 'image/png',
  size: 33,
} as const
const done: ImageBatch = { ...queued, state: 'succeeded', images: [image] }

function reply(data: unknown, status = 200) {
  return new Response(JSON.stringify({ code: 0, message: 'success', data }), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

test('one request retains ordered references and mask on 202, then polls and saves without a new generation', async (t) => {
  const calls: [string, string, unknown][] = []
  const responses = [
    reply(queued, 202),
    reply(done),
    reply({ ...done, saved: true }),
    reply({ items: [done], next_cursor: null }),
    reply(true),
  ]
  t.mock.method(
    globalThis,
    'fetch',
    async (input: string | URL | Request, init?: RequestInit) => {
      const url = new URL(String(input))
      calls.push([
        init?.method ?? 'GET',
        url.pathname + url.search,
        init?.body ? JSON.parse(String(init.body)) : null,
      ])
      return responses.shift()
    },
  )
  const start = await imageGenerations.submit(request)
  assert.equal(isImagePending(start), true)
  const result = await imageGenerations.detail(start.id)
  assert.equal(isImagePending(result), false)
  assert.deepEqual(result, done)
  assert.equal((await imageGenerations.save(result.id)).saved, true)
  assert.deepEqual(await imageGenerations.list('9'.repeat(32)), {
    items: [done],
    next_cursor: null,
  })
  await imageGenerations.remove(result.id)
  const base = '/api/v1/image-generations'
  assert.deepEqual(calls, [
    ['POST', base, request],
    ['GET', base + '/' + done.id, null],
    ['POST', base + '/' + done.id + '/save', {}],
    ['GET', base + '?limit=20&cursor=' + '9'.repeat(32), null],
    ['DELETE', base + '/' + done.id, null],
  ])
})

test('invalid file URLs, foreign IDs and invalid states never enter the gallery', async (t) => {
  const responses = [
    reply({ ...queued, request_id: 'different' }),
    reply({
      ...done,
      images: [{ ...image, url: 'https://example.invalid/redirect' }],
    }),
    reply({ ...done, id: queued.model_id }),
    reply({ items: [{ ...done, images: [] }], next_cursor: null }),
    reply({ items: [], next_cursor: queued.id }),
  ]
  t.mock.method(globalThis, 'fetch', async () => responses.shift())
  await assert.rejects(imageGenerations.submit(request), APIError)
  await assert.rejects(imageGenerations.detail(done.id), APIError)
  await assert.rejects(imageGenerations.detail(done.id), APIError)
  await assert.rejects(imageGenerations.list(), APIError)
  await assert.rejects(imageGenerations.list(done.id), APIError)
  await assert.rejects(imageGenerations.remove('../all'), APIError)
})

test('reads optional pixel dimensions and layer hints, ignoring unsafe extras or malformed hints on usable private files', async (t) => {
  const layer = { z_index: 1, bounds: [0, 2, 800, 512] }
  const replies = [
    reply({
      ...done,
      images: [
        {
          ...image,
          width: 1200,
          height: 600,
          layer: { ...layer, raw_details: 'unused' },
          untrusted: 'unused',
        },
      ],
    }),
    ...[
      [1, 2, 0, 5],
      [0, -1, 3, 4],
      [0, 0, 2, 1, 2],
      [1, 1, 3.5, 5],
    ].map((bounds) =>
      reply({
        ...done,
        images: [
          { ...image, width: -1, height: 0, layer: { ...layer, bounds } },
        ],
      }),
    ),
  ]
  t.mock.method(globalThis, 'fetch', async () => replies.shift())
  assert.deepEqual((await imageGenerations.detail(done.id)).images, [
    { ...image, width: 1200, height: 600, layer },
  ])
  while (replies.length) {
    const [file] = (await imageGenerations.detail(done.id)).images
    assert.equal(file.id, image.id)
    assert.equal(file.layer, undefined)
    assert.equal(file.width, undefined)
    assert.equal(file.height, undefined)
  }
})

test('keeps batch charges scoped to their request and never converts missing costs to zero', async (t) => {
  const id = 'a'.repeat(32)
  const data = {
    batch_id: id,
    requests: 2,
    successful: 1,
    generated_images: 3,
    unknown_costs: 1,
    cost_usd: 0.125 as number | null,
  }
  const calls: URL[] = []
  t.mock.method(
    globalThis,
    'fetch',
    async (input: string | URL | Request, init?: RequestInit) => {
      calls.push(new URL(String(input)))
      assert.equal(init?.method ?? 'GET', 'GET')
      return new Response(
        JSON.stringify({ code: 0, message: 'success', data }),
        { headers: { 'content-type': 'application/json' } },
      )
    },
  )
  await assert.rejects(imageGenerations.usage('../unsafe'), APIError)
  assert.equal(calls.length, 0)
  assert.deepEqual(await imageGenerations.usage(id), data)
  assert.equal(calls[0].pathname, `/api/v1/image-generations/${id}/usage`)
  await assert.rejects(imageGenerations.usage('b'.repeat(32)), APIError)
  data.unknown_costs = 2
  data.cost_usd = 0
  await assert.rejects(imageGenerations.usage(id), APIError)
  data.cost_usd = null
  assert.deepEqual(await imageGenerations.usage(id), data)
  const estimate = {
    requests: 1,
    cost_usd: 0.062857144,
    cost_cny: 0.44,
    input_cny: 0.05,
    output_cny: 0.39,
  }
  Object.assign(data, { estimate })
  assert.deepEqual(await imageGenerations.usage(id), data)
  estimate.requests = 2
  await assert.rejects(imageGenerations.usage(id), APIError)
  estimate.requests = 1
  estimate.output_cny = 0.13
  await assert.rejects(imageGenerations.usage(id), APIError)
  estimate.output_cny = 0.39
  data.unknown_costs = 3
  await assert.rejects(imageGenerations.usage(id), APIError)
})
