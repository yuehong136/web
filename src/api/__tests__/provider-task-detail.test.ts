import test from 'node:test'
import assert from 'node:assert/strict'
import { APIError } from '@/api/client'
import { modelProvidersAPI } from '@/api/llm-providers'

test('only matching provider tasks can expose segments, without unrecognized provider fields', async (t) => {
  const task = { task_id: 'job-2', status: 'running' }
  const row = { index: 0, content: 'text' }
  let data: unknown = task
  const fetch = t.mock.method(
    globalThis,
    'fetch',
    async (input: string | URL | Request, init?: RequestInit) => {
      assert.equal(
        new URL(String(input)).pathname,
        '/api/v1/providers/a%2Fb/instances/stable%20id/tasks/job-2',
      )
      assert.equal(init?.cache, 'no-store')
      return Response.json({ code: 0, data })
    },
  )
  const load = (id = 'job-2') =>
    modelProvidersAPI.instanceTask('a/b', 'stable id', id)
  await assert.rejects(load('../'), APIError)
  assert.equal(fetch.mock.callCount(), 0)
  assert.deepEqual(await load(), task)
  const done = { ...task, status: 'success', segments: [row] }
  data = { ...done, secret: 'private', segments: [{ ...row, private: true }] }
  assert.deepEqual(await load(), done)
  for (data of [
    { ...done, task_id: 'else' },
    { ...done, status: 'failed' },
    { ...done, segments: [] },
    { ...done, segments: [row, row] },
    { ...done, segments: [{ ...row, content: ' ' }] },
  ])
    await assert.rejects(load(), APIError)
})
