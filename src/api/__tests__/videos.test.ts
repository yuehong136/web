import assert from 'node:assert/strict'
import test from 'node:test'
import { apiClient, APIError } from '@/api/client'
import type { TenantModel } from '@/api/llm-provider-types'
import {
  videos,
  canCancelVideo,
  awaitingVideo,
  supportsVideo,
  videoSizes,
  videoResolution,
  type VideoJob,
  type VideoRequest,
} from '@/api/videos'

const input: VideoRequest = {
  model_id: 'a'.repeat(32),
  frame_id: 'b'.repeat(32),
  request_id: 'clip-100',
  prompt: 'Sunrise',
  seconds: 10,
  size: '720x1280',
}
const queued: VideoJob = {
  ...input,
  object: 'video',
  model: 'doubao-seedance-2-5-260628',
  provider: 'VolcEngine',
  id: 'c'.repeat(32),
  status: 'queued',
  created_at: 12345,
  updated_at: 12345,
  error_code: null,
  bytes: null,
  total_tokens: null,
  cost_usd: null,
}
const done: VideoJob = { ...queued, status: 'succeeded', bytes: 16 }
const raw = new Uint8Array([
  0, 0, 0, 16, 102, 116, 121, 112, 105, 115, 111, 109, 0, 0, 0, 0,
])
const reply = (data: unknown, status = 200) =>
  new Response(JSON.stringify({ code: 0, message: '', data }), {
    status,
    headers: { 'content-type': 'application/json' },
  })

test('accepts only the configured current video models and gates cancellation by provider', () => {
  const model: TenantModel = {
    id: queued.model_id,
    provider_id: 'v',
    provider_name: queued.provider,
    name: queued.model,
    instance_id: 'i',
    instance_name: 'Ark',
    status: 'active',
    effective_status: 'active',
    max_tokens: 0,
    is_tools: false,
    model_types: ['video_generation'],
  }
  assert.ok(supportsVideo(model))
  const kling = { ...model, provider_name: 'Kling', name: 'kling-4.0' }
  const flash = { ...kling, name: 'kling-4.0-flash' }
  const preview = { ...kling, name: 'kling-4.5-preview' }
  assert.ok(
    supportsVideo(kling) && supportsVideo(flash) && supportsVideo(preview),
  )
  assert.deepEqual(videoSizes(preview).map(videoResolution), [
    '480p',
    '480p',
    '1080p',
    '1080p',
  ])
  assert.equal(videoSizes(preview)[0], '854x480')
  assert.ok(!supportsVideo({ ...kling, name: 'kling-image-4.0' }))
  assert.deepEqual(videoSizes(kling).map(videoResolution), [
    '720p',
    '720p',
    '1080p',
    '1080p',
    '4K',
    '4K',
  ])
  assert.deepEqual(videoSizes(flash), videoSizes(model))
  assert.ok(!canCancelVideo({ ...queued, provider: 'Kling' }))
  assert.ok(
    supportsVideo({ ...model, name: 'doubao-seedance-2-5-flash-261115' }),
  )
  assert.ok(
    supportsVideo({
      ...model,
      provider_name: 'Google Cloud',
      name: 'gemini-omni-1.2-flash',
    }),
  )
  assert.ok(!supportsVideo({ ...model, effective_status: 'inactive' }))
  assert.ok(!supportsVideo({ ...model, name: 'old' }))
  assert.ok(canCancelVideo(queued))
  assert.ok(!canCancelVideo({ ...queued, status: 'running' }))
  assert.ok(
    canCancelVideo({ ...queued, status: 'running', provider: 'Google Cloud' }),
  )
  assert.ok(
    !canCancelVideo({
      ...queued,
      status: 'copy_failed',
      provider: 'Google Cloud',
    }),
  )
  for (const status of [
    'submitting',
    'queued',
    'running',
    'copying',
    'copy_failed',
  ] as const)
    assert.ok(awaitingVideo({ ...queued, status }))
  for (const status of [
    'succeeded',
    'unknown',
    'failed',
    'expired',
    'cancelled',
  ] as const)
    assert.ok(!awaitingVideo({ ...queued, status }))
})

test('one POST with a frame, a page refresh and an unconfirmed cancel never schedule another video', async (t) => {
  const calls: [string, string, unknown][] = []
  const responses = [
    reply(queued, 202),
    reply({ items: [queued], next_cursor: null }),
    reply({ ...queued, status: 'running' }),
    reply(true),
  ]
  t.mock.method(
    globalThis,
    'fetch',
    async (url: string, config: RequestInit) => {
      const location = new URL(url)
      calls.push([
        config.method ?? 'GET',
        location.pathname + location.search,
        config.body ? JSON.parse(String(config.body)) : null,
      ])
      return responses.shift()
    },
  )
  assert.deepEqual(await videos.submit(input), queued)
  assert.deepEqual(await videos.list(input.model_id), {
    items: [queued],
    next_cursor: null,
  })
  assert.equal((await videos.cancel(queued.id)).status, 'running')
  await videos.remove(queued.id)
  const root = '/api/v1/videos'
  assert.deepEqual(calls, [
    ['POST', root, input],
    ['GET', root + '?limit=20&cursor=' + input.model_id, null],
    ['POST', root + '/' + queued.id + '/cancel', {}],
    ['DELETE', root + '/' + queued.id, null],
  ])
})
test('rejects malformed IDs, foreign acknowledgements and unexpected states', async (t) => {
  const responses = [
    reply({ ...queued, request_id: 'other-clip' }),
    reply({ ...queued, id: input.model_id }),
    reply({ items: [{ ...queued, status: 'pending' }], next_cursor: null }),
    reply({ items: [{ ...done, bytes: null }], next_cursor: null }),
    reply({ items: [], next_cursor: input.model_id }),
  ]
  const fn = t.mock.method(globalThis, 'fetch', async () => responses.shift())
  await assert.rejects(
    videos.submit({ ...input, frame_id: 'https://example.invalid/' }),
    APIError,
  )
  await assert.rejects(videos.remove('../all'), APIError)
  await assert.rejects(videos.content(queued), APIError)
  assert.equal(fn.mock.callCount(), 0)
  await assert.rejects(videos.submit(input), APIError)
  await assert.rejects(videos.cancel(queued.id), APIError)
  await assert.rejects(videos.list(), APIError)
  await assert.rejects(videos.list(), APIError)
  await assert.rejects(videos.list(input.model_id), APIError)
})

test('only complete authenticated MP4s are handed to the player', async (t) => {
  apiClient.setAuthToken('fixture')
  t.after(() => apiClient.setAuthToken(null))
  const mp4 = (body = raw, mime = 'video/mp4', length = 16) =>
    new Response(body, {
      headers: { 'content-type': mime, 'content-length': String(length) },
    })
  const responses = [
    mp4(),
    mp4(raw, 'text/html'),
    mp4(new Uint8Array(16)),
    mp4(raw, 'video/mp4', 10),
    mp4(raw.slice(0, 10)),
  ]
  t.mock.method(
    globalThis,
    'fetch',
    async (url: string, config: RequestInit) => {
      assert.equal(
        new URL(url).pathname,
        '/api/v1/videos/' + done.id + '/content',
      )
      assert.equal(
        new Headers(config.headers).get('authorization'),
        'Bearer fixture',
      )
      assert.equal(config.cache, 'no-store')
      assert.equal(config.redirect, 'error')
      return responses.shift()
    },
  )
  assert.deepEqual(
    new Uint8Array(await (await videos.content(done)).arrayBuffer()),
    raw,
  )
  for (let i = 0; i < 4; i++)
    await assert.rejects(videos.content(done), APIError)
})
