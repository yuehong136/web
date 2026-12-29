import assert from 'node:assert/strict'
import test from 'node:test'
import { APIError } from '@/api/client'
import { modelProvidersAPI } from '@/api/llm-providers'

test('saved connection catalog refuses partial, duplicate or mixed inventories and incomplete write receipts', async (t) => {
  const id = 'a'.repeat(32)
  const row = {
    model_name: 'voice',
    display_name: 'Voice',
    model_types: ['tts'],
    features: [],
    max_tokens: 0,
    is_tools: false,
    source: 'remote',
  }
  const catalog = {
    instance_id: id,
    version: 'b'.repeat(64),
    supports_remote: true,
    remote: true,
    items: [row],
    total: 1,
  }
  let data: unknown = catalog
  const selection = {
    remote: true,
    version: catalog.version,
    models: [
      {
        model_name: 'voice',
        model_types: ['tts' as const],
        max_tokens: 1024,
        is_tools: false,
      },
    ],
  }
  t.mock.method(
    globalThis,
    'fetch',
    async (input: string | URL | Request, init?: RequestInit) => {
      const url = new URL(String(input))
      assert.equal(url.search, '')
      assert.equal(init?.cache, 'no-store')
      const importing = url.pathname.endsWith('/model-imports')
      assert.equal(
        url.pathname,
        `/api/v1/providers/a%2Fb/instances/${id}/${importing ? 'model-imports' : 'model-catalog'}`,
      )
      if (init?.method === 'POST')
        assert.deepEqual(
          JSON.parse(String(init.body)),
          importing ? selection : {},
        )
      else assert.equal(init?.body, undefined)
      return Response.json({ code: 0, message: 'success', data })
    },
  )
  const read = () => modelProvidersAPI.instanceCatalog('a/b', id, true)
  assert.deepEqual(await read(), catalog)
  await assert.rejects(
    modelProvidersAPI.instanceCatalog('a/b', id, false),
    APIError,
  )
  for (data of [
    { ...catalog, total: 2 },
    { ...catalog, total: 2, items: [row, row] },
    { ...catalog, instance_id: 'c'.repeat(32) },
    { ...catalog, remote: false },
    { ...catalog, version: '' },
  ]) {
    await assert.rejects(read(), APIError)
  }
  const write = () => modelProvidersAPI.importModels('a/b', id, selection)
  const receipt = { instance_id: id, added: [], skipped: ['voice'] }
  data = receipt
  assert.deepEqual(await write(), receipt)
  for (data of [
    { ...receipt, skipped: [] },
    { ...receipt, skipped: ['other'] },
    { ...receipt, skipped: ['voice', 'voice'] },
    { ...receipt, instance_id: 'c'.repeat(32) },
  ]) {
    await assert.rejects(write(), APIError)
  }
})
