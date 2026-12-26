import assert from 'node:assert/strict'
import test from 'node:test'
import { resolveModelIdentity } from '@/lib/model-identity'
import { defaultChatSettings } from '@/components/chat/chat-settings.constants'
import { settingsToDialogUpdate } from '@/hooks/chat-settings-payload'
import {
  getLLMModelAliases,
  parseLLMValue,
  resolveLLMValue,
  resolveLLMDisplayValue,
  selectedModelToolSupport,
  hasSelectedModelCapability,
} from '@/stores/model'
import { llmAPI, projectTenantModels } from '../llm'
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

const provider = 'LM-Studio'
const quant = 'text-embedding-nomic-embed-text-v1.5@q8_0'
const registered = (
  key: string,
  name: string,
  instance: string,
  vision = false,
) => ({
  id: key.repeat(32),
  name,
  provider_id: 'p',
  provider_name: provider,
  instance_id: instance,
  instance_name: instance,
  status: 'active' as const,
  effective_status: 'active' as const,
  max_tokens: 8192,
  is_tools: vision,
  model_types: vision
    ? ['chat' as const, 'image2text' as const]
    : ['chat' as const],
})

test('provider references split from the right without dropping quantization or a hash in a model name', () => {
  for (const name of [quant, 'org/model@sha@q8_0', 'model#tag@q4', 'gemma']) {
    for (const suffix of ['', '#CI']) {
      assert.deepEqual(parseLLMValue(name + '@' + provider + suffix), {
        modelName: name,
        providerName: provider,
      })
    }
  }
  assert.deepEqual(parseLLMValue('plain'), {
    modelName: 'plain',
    providerName: null,
  })
  assert.equal(resolveLLMValue({}, '').matched, false)
})

test('legacy selectors identify the same instance in pickers, history, tools and actual save payloads', () => {
  for (const name of [quant, 'org/model@sha@q8_0', 'gemma']) {
    const primary = registered('a', name, 'lmstudio'),
      alternate = registered('b', name, 'CI', true)
    const providers = projectTenantModels([primary, alternate])
    assert.equal(
      resolveLLMValue(providers, name + '@' + provider).matched,
      false,
    )
    for (const record of [primary, alternate]) {
      const row = providers[provider].llm.find((m) => m.id === record.id)!
      for (const alias of [
        name + '@' + record.instance_name + '@' + provider,
        name + '@' + provider + '#' + record.instance_name,
      ]) {
        assert.ok(getLLMModelAliases(row, provider).includes(alias))
        assert.deepEqual(resolveLLMValue(providers, alias), {
          modelName: name,
          providerName: provider,
          matched: true,
          value: alias,
        })
        assert.deepEqual(
          resolveModelIdentity(providers, alias),
          resolveModelIdentity(providers, record.id),
        )
        assert.equal(resolveLLMDisplayValue(providers, alias), record.id)
        assert.equal(
          selectedModelToolSupport(providers, alias),
          record.is_tools,
        )
        assert.equal(
          hasSelectedModelCapability(providers, alias, 'image2text'),
          record.is_tools,
        )
        const request = settingsToDialogUpdate(
          { ...defaultChatSettings, llmId: alias },
          '',
          providers,
        )
        assert.equal(request.llm_id, record.id)
        assert.equal(
          request.llm_setting?.model_type,
          record.is_tools ? 'image2text' : 'chat',
        )
      }
    }
    const defaults = projectTenantModels([registered('c', name, 'default')])
    for (const ref of [
      name,
      name + '@' + provider,
      name + '@default@' + provider,
    ]) {
      assert.equal(resolveLLMDisplayValue(defaults, ref), 'c'.repeat(32))
    }
  }
})

test('ambiguous names, disabled collisions and absent IDs never select a different registration', () => {
  const model = registered('a', 'embed@q8', 'default')
  const collision = registered('b', 'embed', 'q8', true)
  const missing = 'e'.repeat(32)
  const providers = projectTenantModels([
    model,
    { ...collision, effective_status: 'inactive' },
    registered('d', missing, 'third'),
  ])
  for (const ref of [
    'embed@q8@' + provider,
    missing,
    'embed@' + provider + '#q8',
  ]) {
    assert.equal(resolveLLMValue(providers, ref, true).matched, false)
    assert.equal(resolveLLMDisplayValue(providers, ref), ref)
    assert.throws(
      () =>
        settingsToDialogUpdate(
          { ...defaultChatSettings, llmId: ref },
          '',
          providers,
        ),
      /chat-model-unavailable/,
    )
  }
  assert.equal(resolveModelIdentity(providers, missing).label, undefined)
  assert.equal(resolveLLMDisplayValue(providers, model.id), model.id)
  assert.equal(
    resolveLLMDisplayValue(providers, 'embed@q8@default@' + provider),
    model.id,
  )
})
