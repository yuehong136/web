import assert from 'node:assert/strict'
import test from 'node:test'
import { apiClient } from '../client'
import { dialogAPI } from '../dialog'

test('Studio never sends an empty selection or retries a deleted ID', async (t) => {
  const requests: [string, unknown][] = []
  const responses: unknown[] = [
    { success_count: 1, failed_ids: ['b'], errors: ['untrusted'] },
    true,
    { success_count: 1 },
    { success_count: 1, failed_ids: ['foreign'] },
    { success_count: 2 },
    false,
  ]
  t.mock.method(
    apiClient,
    'delete',
    async (path: string, options: { data?: unknown }) => {
      requests.push([path, options.data])
      return responses.shift()
    },
  )
  for (const selection of [[], [' '], ['a', ''], ['..']]) {
    await assert.rejects(dialogAPI.deleteSelected(selection))
    await assert.rejects(dialogAPI.bulkDeleteChats(selection))
  }
  assert.equal(requests.length, 0)
  const first = await dialogAPI.deleteSelected(['a', 'a', 'b'])
  assert.deepEqual(first, { deleted: ['a'], failed: ['b'] })
  assert.deepEqual(await dialogAPI.deleteSelected(first.failed), {
    deleted: ['b'],
    failed: [],
  })
  assert.deepEqual(requests, [
    ['/chats', { ids: ['a', 'b'] }],
    ['/chats/b', undefined],
  ])
  await assert.rejects(dialogAPI.deleteSelected(['a', 'b']))
  await assert.rejects(dialogAPI.deleteSelected(['a', 'b']))
  assert.deepEqual(await dialogAPI.deleteSelected(['a', 'b']), {
    deleted: ['a', 'b'],
    failed: [],
  })
  await assert.rejects(dialogAPI.deleteSelected(['c']))
})
