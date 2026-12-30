import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { AgentDsl } from '@/types/agent'
import {
  bindTemplateModels,
  eligibleProviders,
  templateModelRequirements,
} from '../template-model-binding'

const chat = 'a'.repeat(32)
const image2text = 'b'.repeat(32)
const existing = 'c'.repeat(32)
function fixture(): AgentDsl {
  const dsl: AgentDsl = {
    components: {},
    graph: { nodes: [], edges: [] },
    history: [],
    globals: {},
    reference: [],
    messages: [],
    retrieval: [],
  }
  function step(
    id: string,
    component_name: string,
    params: Record<string, unknown>,
  ) {
    dsl.components[id] = {
      obj: { component_name, params },
      downstream: [],
      upstream: [],
    }
    dsl.graph?.nodes.push({
      id,
      position: { x: 0, y: 0 },
      data: { label: component_name, name: id, form: structuredClone(params) },
    })
  }
  step('decide', 'Categorize', { llm_id: '  ', parameters: { temperature: 0 } })
  step('pinned', 'Agent', { llm_id: existing })
  step('main', 'Agent', {
    tools: [
      {
        component_name: 'Agent',
        id: 'read',
        params: { llm_id: '', llm_filter: 'image2text' },
      },
      { component_name: 'Agent', params: { llm_id: '' } },
      { component_name: 'Retrieval', params: { top_k: 5 } },
    ],
  })
  step('read', 'Agent', { llm_filter: 'image2text' })
  step('off', 'Extractor', { llm_id: '', field_name: ' ' })
  step('pass', 'Extractor', {})
  step('summarize', 'Extractor', { field_name: 'summary', prompt: 'SUMMARIZE' })
  return dsl
}

test('pairs graph, executable and nested forms, respecting configured and inactive steps', () => {
  const dsl = fixture()
  const expected = fixture()
  assert.deepEqual(templateModelRequirements(dsl), [
    { kind: 'chat', count: 4, tools: true },
    { kind: 'image2text', count: 1, tools: false },
  ])
  const copy = bindTemplateModels(dsl, { chat, image2text })
  for (const key of ['decide', 'main', 'summarize', 'read']) {
    const params = expected.components[key].obj.params
    params.llm_id = key === 'read' ? image2text : chat
    if (key === 'main') {
      const tools = params.tools as { params: Record<string, unknown> }[]
      tools[0].params.llm_id = image2text
      tools[1].params.llm_id = chat
    }
    const node = expected.graph?.nodes.find((node) => node.id === key)
    assert.ok(node)
    node.data.form = structuredClone(params)
  }
  assert.deepEqual(copy, expected)
  assert.deepEqual(templateModelRequirements(copy), [])
  assert.deepEqual(bindTemplateModels(copy, {}), copy)
  assert.deepEqual(dsl, fixture())
  assert.throws(
    () => bindTemplateModels(dsl, { chat }),
    /Missing template model/,
  )
  assert.throws(
    () => bindTemplateModels(dsl, { chat: 'reader@Fixture', image2text }),
    /Missing template model/,
  )
  assert.deepEqual(dsl, fixture())
})

test('keeps distinct same-name instances with matching capabilities and real IDs', () => {
  const reader = { name: 'Reader', used_token: 0, type: 'chat' as const }
  const catalog = {
    Fixture: {
      tags: '',
      llm: [
        { ...reader, instance_name: 'first', id: chat, is_tools: false },
        {
          ...reader,
          instance_name: 'second',
          reference: image2text,
          is_tools: true,
          model_types: ['chat', 'image2text'] as ['chat', 'image2text'],
        },
        {
          ...reader,
          instance_name: 'invalid',
          reference: 'model@provider',
          is_tools: true,
        },
        { ...reader, instance_name: 'unnamed' },
      ],
    },
  }
  const options = (kind: 'chat' | 'image2text', tools: boolean) =>
    eligibleProviders(catalog, { kind, tools }).Fixture.llm.map(
      (row) => row.instance_name,
    )
  assert.deepEqual(options('chat', false), ['first', 'second'])
  assert.deepEqual(options('chat', true), ['second'])
  assert.deepEqual(options('image2text', false), ['second'])
  assert.equal(catalog.Fixture.llm.length, 4)
})
