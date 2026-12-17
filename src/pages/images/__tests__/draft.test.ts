import { describe, expect, it } from 'vitest'
import type { TenantModel } from '@/api/llm-provider-types'
import {
  canGenerate,
  createSubmissionKeys,
  initialDraft,
  selectedParameters,
  visibleParameters,
} from '../draft'

const model: TenantModel = {
  id: 'a'.repeat(32),
  name: 'Image',
  provider_name: 'Fixture',
  provider_id: 'p',
  instance_name: 'Test',
  instance_id: 'i',
  status: 'active',
  effective_status: 'active',
  is_tools: false,
  max_tokens: 0,
  model_types: ['image_generation'],
  image_generation: {
    parameters: { size: { type: 'string' } },
    per_request: [],
  },
}
const models = [
  model,
  {
    ...model,
    id: 'b'.repeat(32),
    image_generation: {
      ...model.image_generation!,
      mask_encoding: 'alpha' as const,
    },
  },
].filter(canGenerate)

describe('drawing workspace', () => {
  it('selects a capable model for the chat deep link and accepts only file IDs', () => {
    const ref = 'c'.repeat(32)
    expect(initialDraft(ref, models)).toMatchObject({
      image_ids: [ref],
      model_id: 'b'.repeat(32),
    })
    expect(initialDraft('https://example.org/image', models)).toMatchObject({
      image_ids: [],
      model_id: model.id,
    })
    expect(canGenerate({ ...model, effective_status: 'inactive' })).toBe(false)
    expect(
      canGenerate({
        ...model,
        image_generation: {
          max_references: 0,
          per_request: [],
          parameters: {},
        },
      }),
    ).toBe(false)
    expect(canGenerate({ ...model, image_generation: undefined })).toBe(false)
  })
  it('keeps one request ID on ambiguous retries, not on new versions or confirmed reruns', () => {
    const keys = createSubmissionKeys()
    const draft = initialDraft(null, models)
    const first = keys.request(draft)
    expect(first.request_id).toMatch(/^[a-z0-9_-]{8,96}$/i)
    expect(keys.request({ ...draft, prompt: 'changed' }).request_id).not.toBe(
      first.request_id,
    )
    expect(keys.request({ ...draft })).toEqual(first)
    keys.confirm(draft)
    expect(keys.request(draft).request_id).not.toBe(first.request_id)
  })
  it('sends only active parameters including false and zero but omitting empty nested options', () => {
    const schema = {
      background: { type: 'string' },
      moderation: { type: 'string' },
      seed: { type: 'integer' },
      watermark: { type: 'boolean' },
      layer_decomposition_options: {
        type: 'object',
        properties: { max_images: { type: 'integer' } },
      },
    }
    const values = {
      moderation: 'low',
      background: 'transparent',
      seed: 0,
      watermark: false,
      old: 'obsolete',
      layer_decomposition_options: { max_images: '', obsolete: true },
    }
    expect(
      selectedParameters(values, visibleParameters(schema, true, true)),
    ).toEqual({ seed: 0, watermark: false })
    expect(
      selectedParameters(
        { ...values, layer_decomposition_options: { max_images: 4 } },
        visibleParameters(schema, false, true),
      ),
    ).toEqual({ seed: 0, watermark: false, background: 'transparent' })
  })
})
