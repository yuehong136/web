import assert from 'node:assert/strict'
import { afterEach, beforeEach, test } from 'node:test'
import { apiClient, APIError } from '../client'
import { readSharedPreview, readSharedThumbnail } from '../shared-documents'

const original = globalThis.fetch
const token = 'share-credential'
const id = 'document_1'
const calls: string[] = []
let response: Response
beforeEach(() => {
  calls.length = 0
  apiClient.setAuthToken('signed-in')
  globalThis.fetch = async (input, config) => {
    calls.push(String(input))
    assert.equal(
      new Headers(config?.headers).get('Authorization'),
      'Bearer ' + token,
    )
    assert.equal(config?.redirect, 'error')
    assert.equal(config?.credentials, 'omit')
    assert.equal(config?.referrerPolicy, 'no-referrer')
    assert.equal(config?.cache, 'no-store')
    assert(!String(input).includes(token))
    return response
  }
})
afterEach(() => {
  globalThis.fetch = original
  apiClient.setAuthToken(null)
})
test('shared document reads are restricted to the preview and thumbnail routes', async () => {
  response = new Response('Hello')
  assert.equal(await (await readSharedPreview(id, token)).text(), 'Hello')
  response = Response.json({
    code: 0,
    data: { [id]: '/api/v1/documents/images/kb-a%2Fb%25.png' },
  })
  assert.deepEqual(await readSharedThumbnail(id, token), {
    imageId: 'kb-a/b%.png',
  })
  assert.match(calls[0], /\/api\/v1\/documents\/document_1\/preview$/)
  assert.match(calls[1], /\/api\/v1\/thumbnails\?doc_ids=document_1$/)
})
test('refuses supplied URLs, malformed IDs, and missing credentials before sending', async () => {
  for (const reader of [readSharedPreview, readSharedThumbnail]) {
    for (const value of [
      '..',
      '/other/download',
      'https://example.test/a',
      'bad#path',
      'x?auth=bad',
      '',
    ])
      await assert.rejects(reader(value, token), APIError)
    await assert.rejects(reader(id, '  '), APIError)
  }
  assert.equal(calls.length, 0)
})
test('shared thumbnails ignore unrelated documents, arbitrary URLs and active data', async () => {
  for (const value of [
    null,
    'https://example.test/a',
    '//example.test/a',
    'data:image/svg+xml;base64,AAAA',
    '/api/v1/documents/runtime/id/image',
    '/api/v1/documents/images/kb-a?param=1',
    '/api/v1/documents/images/kb-%invalid',
  ]) {
    response = Response.json({
      code: 0,
      data: { [id]: value, other: '/api/v1/documents/images/kb-unrelated' },
    })
    assert.equal(await readSharedThumbnail(id, token), null)
  }
  response = Response.json({
    code: 0,
    data: { [id]: 'data:image/png;base64,AAAA' },
  })
  assert.deepEqual(await readSharedThumbnail(id, token), {
    inline: 'data:image/png;base64,AAAA',
  })
})
test('authorization failures, active markup, envelopes and empty bodies never become previews', async () => {
  for (response of [
    new Response('', { status: 401 }),
    new Response('<html>', { headers: { 'Content-Type': 'text/html' } }),
    new Response('<svg>', { headers: { 'Content-Type': 'image/svg+xml' } }),
    Response.json({ code: 109 }),
    new Response(''),
  ]) {
    await assert.rejects(
      readSharedPreview(id, token),
      (error) =>
        error instanceof APIError &&
        (response.status !== 401 || error.status === 401),
    )
  }
  response = Response.json(
    { code: 109, message: 'private', data: null },
    { status: 401 },
  )
  await assert.rejects(
    readSharedThumbnail(id, token),
    (error) => error instanceof APIError && error.status === 401,
  )
  assert.equal(calls.length, 6)
})
