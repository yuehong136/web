import assert from 'node:assert/strict'
import test from 'node:test'
import { apiClient, APIError } from '@/api/client'
import { createLangfuseAPI } from '@/api/langfuse'

const api = createLangfuseAPI('https://app.test')
const keys = {
  host: 'https://traces.test',
  public_key: 'public-fixture',
  secret_key: 'private-fixture',
}
const saved = { host: keys.host, tenant_id: 't' }
const info = { ...saved, project_id: 'abc', project_name: 'Fixture project' }

test('Langfuse uses only the credential request body and only returns project metadata', async (t) => {
  const calls: string[] = []
  t.mock.method(
    globalThis,
    'fetch',
    async (input: string | URL | Request, init?: RequestInit) => {
      assert.equal(String(input), 'https://app.test/api/v1/langfuse/api-key')
      const method = init?.method ?? 'GET'
      calls.push(method)
      assert.equal(init?.cache, 'no-store')
      assert(!JSON.stringify(init?.headers).includes('private-fixture'))
      if (method === 'POST' || method === 'PUT')
        assert.deepEqual(JSON.parse(String(init?.body)), keys)
      const data = method === 'DELETE' ? true : { ...info, ...keys }
      return new Response(JSON.stringify({ retcode: 0, data }), {
        headers: { 'content-type': 'application/json' },
      })
    },
  )
  assert.deepEqual(await api.save(keys, false), saved)
  assert.deepEqual(await api.get(), { ...info, status: 'connected' })
  assert.deepEqual(await api.save(keys, true), saved)
  assert.equal(await api.remove(), true)
  assert.deepEqual(calls, ['POST', 'GET', 'PUT', 'DELETE'])
})

test('absence, bad credentials and unreachable projects are distinct from failed or malformed reads', async (t) => {
  const failure = (code: string, details?: unknown) =>
    new APIError(200, code, 'private-fixture', details)
  const get = t.mock.method(apiClient, 'get')
  for (const [code, configured, status] of [
    ['102', false, 'empty'],
    ['102', true, 'invalid'],
    ['500', true, 'unreachable'],
  ] as const) {
    get.mock.mockImplementationOnce(async () => {
      throw failure(code, { configured })
    })
    assert.deepEqual(await api.get(), { status })
  }
  for (const error of [
    failure('500'),
    failure('102', { configured: 'false' }),
    new APIError(403, '102', 'private-fixture', { configured: true }),
  ]) {
    get.mock.mockImplementationOnce(async () => {
      throw error
    })
    await assert.rejects(
      api.get(),
      (e: unknown) =>
        e instanceof APIError &&
        !e.message.includes('private-fixture') &&
        !e.details,
    )
  }
  for (const response of [
    { retcode: 0, data: false },
    { retcode: 0, data: saved },
    info,
  ]) {
    get.mock.mockImplementationOnce(async <T>() => response as T)
    await assert.rejects(api.get())
  }
  t.mock.method(apiClient, 'delete', async () => ({ retcode: 0, data: false }))
  await assert.rejects(api.remove())
})

test('bad URL credentials and empty secrets fail before transport', async (t) => {
  const post = t.mock.method(apiClient, 'post')
  for (const input of [
    { ...keys, host: 'https://unsafe:secret@example.test' },
    { ...keys, secret_key: '  ' },
  ]) {
    await assert.rejects(api.save(input, false), APIError)
  }
  assert.equal(post.mock.callCount(), 0)
})
