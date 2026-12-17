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
