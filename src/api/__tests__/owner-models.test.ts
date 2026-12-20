import assert from 'node:assert/strict'
import test from 'node:test'
import { resolveModelIdentity } from '@/lib/model-identity'
import { resolveLLMValue } from '@/stores/model'
import { llmAPI } from '../llm'
import { APIError } from '../client'

test('owner scopes chat and retrieval inventories and foreign rows fail closed', async (t) => {
  const owner = 'Team + A/B'
  const requests: URL[] = []
  let tenant = owner
  const model = (index: number) => ({
    id: String(index).repeat(32),
    tenant_id: tenant,
    name: 'same',
    provider_id: 'provider',
    provider_name: 'Example',
    instance_id: 'i' + index,
    instance_name: 'entry-' + index,
    model_types: ['chat', 'rerank'],
    status: 'active',
    effective_status: 'active',
    max_tokens: 1024,
    is_tools: false,
  })
  t.mock.method(globalThis, 'fetch', async (input: string) => {
    requests.push(new URL(input))
    return Response.json({
      code: 0,
      data: { items: [model(1), model(2)], total: 2, page: 1, page_size: 100 },
    })
  })
  const scope = { owner_tenant_id: owner }
  const providers = await llmAPI.getMyLLMs(scope)
  const rerank = await llmAPI.list({ ...scope, mdl_type: 'rerank' })
  assert.deepEqual(
    rerank.Example.map((row) => row.id),
    [model(1).id, model(2).id],
  )
  assert.equal(resolveLLMValue(providers, 'same@Example').matched, false)
  for (const index of [1, 2]) {
    const ref = 'same@entry-' + index + '@Example'
    assert.ok(resolveLLMValue(providers, ref).matched)
    assert.deepEqual(
      resolveModelIdentity(providers, ref),
      resolveModelIdentity(providers, model(index).id),
    )
  }
  tenant = 'different'
  await assert.rejects(llmAPI.getMyLLMs(scope), APIError)
  await llmAPI.getMyLLMs()
  assert.deepEqual(
    requests.map((url) => url.searchParams.get('owner_tenant_id')),
    [owner, owner, owner, null],
  )
})
