import assert from 'node:assert/strict'
import test from 'node:test'
import {
  catalogModelSchema,
  imageGenerationSchema,
  modelDefaultSchema,
  modelTypesSchema,
  tenantModelSchema,
} from '../llm-provider-types'
import { skillConfigSchema, skillModelSchema } from '../skill-types'

const id = 'a'.repeat(32)
const tenantModel = {
  id,
  name: 'm',
  provider_id: 'p',
  provider_name: 'P',
  instance_id: 'i',
  instance_name: 'I',
  model_types: ['chat', 'vision'],
  status: 'active',
  effective_status: 'active',
  max_tokens: 0,
  is_tools: true,
}

test('a tenant model gets canonical capability names and keeps unknown fields', () => {
  const model = tenantModelSchema.parse({ ...tenantModel, later_field: 1 })
  assert.deepEqual(model.model_types, ['chat', 'image2text'])
  assert.equal(model.later_field, 1)
})

test('a tenant model with a broken field is refused', () => {
  for (const patch of [
    { id: id.toUpperCase() },
    { id: `${id}\n` },
    { name: '' },
    { model_types: [] },
    { model_types: ['vision', 'image2text'] },
    { model_types: ['unknown'] },
    { max_tokens: -1 },
    { max_tokens: 1.5 },
    { max_tokens: 2 ** 53 },
    { status: 'paused' },
    { extra: { verify: 'maybe' } },
  ])
    assert.equal(
      tenantModelSchema.safeParse({ ...tenantModel, ...patch }).success,
      false,
      JSON.stringify(patch),
    )
})

test('a cleared default model is an empty id, not any other text', () => {
  const row = {
    model_type: 'asr',
    model_id: '',
    model_provider: null,
    model_instance: null,
    model_name: null,
    enable: false,
  }
  assert.equal(modelDefaultSchema.parse(row).model_type, 'speech2text')
  assert.equal(
    modelDefaultSchema.safeParse({ ...row, model_id: 'gpt' }).success,
    false,
  )
})

test('a catalog model gets an empty alias list, and its names carry no spaces around them', () => {
  const row = { name: 'a', model_types: ['music'] }
  assert.deepEqual(catalogModelSchema.parse(row).alias, [])
  for (const patch of [{ name: ' a' }, { name: '' }, { model_types: [] }])
    assert.equal(
      catalogModelSchema.safeParse({ ...row, ...patch }).success,
      false,
    )
})

test('image models: nested parameters are checked, unknown edit modes are dropped', () => {
  const spec = (parameter: unknown, edit_modes: unknown = ['whole']) =>
    imageGenerationSchema.safeParse({
      parameters: { box: { type: 'object', properties: { x: parameter } } },
      per_request: [],
      edit_modes,
    })
  assert.equal(spec({ type: 'number', minimum: 0 }).success, true)
  assert.equal(spec({ type: 1 }).success, false)
  assert.equal(spec({ type: 'number' }, ['later']).data?.edit_modes, undefined)
})

test('a list of capabilities needs at least one', () => {
  assert.deepEqual(modelTypesSchema.parse(['chat']), ['chat'])
  assert.equal(modelTypesSchema.safeParse([]).success, false)
  assert.equal(modelTypesSchema.safeParse(['vision']).success, false)
})

test('the model id nests in schemas built with the full zod', () => {
  const model = {
    id,
    name: 'm',
    provider: 'P',
    type: 'embedding',
    max_tokens: 1,
    available: true,
    reason: null,
  }
  assert.equal(skillModelSchema.safeParse(model).success, true)
  assert.equal(skillModelSchema.safeParse({ ...model, id: 'x' }).success, false)
  const embedding = skillConfigSchema.shape.embedding_model_id
  assert.equal(embedding.parse(null), null)
  assert.equal(embedding.parse(id), id)
  assert.equal(embedding.safeParse('x').success, false)
})
