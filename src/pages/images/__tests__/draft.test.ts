import { describe, expect, it } from 'vitest'
import {
  billingWarning,
  exceedsWanPrompt,
  referenceLimits,
} from '@/components/image-editor/image-limits'
import type { ImageBatch } from '@/api/image-generations'
import type { TenantModel } from '@/api/llm-provider-types'
import {
  canGenerate,
  createSubmissionKeys,
  initialDraft,
  selectedParameters,
  sizeIssue,
  repeatWarning,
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

describe('provider constraints and billing warnings', () => {
  it('reserves a FLUX reference slot for a mask, without increasing smaller limits', () => {
    const spec = {
      parameters: {},
      per_request: [],
      mask_encoding: 'grayscale' as const,
      max_references: 10,
    }
    const flux = { provider_name: 'BFL', image_generation: spec }
    expect(referenceLimits(flux)).toEqual({ max: 10, masked: 9 })
    expect(
      referenceLimits({
        ...flux,
        image_generation: { ...spec, max_references: 5 },
      }),
    ).toEqual({ max: 5, masked: 5 })
    expect(referenceLimits({ ...flux, provider_name: 'Gemini' })).toEqual({
      max: 10,
      masked: 10,
    })
    expect(referenceLimits(model)).toEqual({ max: 16, masked: 0 })
  })
  it('retains only one dimension mode and validates both dimensions and matching a reference', () => {
    const schema = {
      resolution: { type: 'string' },
      aspect_ratio: { type: 'string' },
      width: { type: 'integer' },
      height: { type: 'integer' },
    }
    const values = {
      resolution: '1MP',
      aspect_ratio: 'match_first_image',
      width: 1280,
      height: 720,
    }
    const exact = selectedParameters(
      values,
      visibleParameters(schema, false, false, true),
    )
    const presets = selectedParameters(
      values,
      visibleParameters(schema, false, false, false),
    )
    expect(exact).toEqual({ width: 1280, height: 720 })
    expect(presets).toEqual({
      resolution: '1MP',
      aspect_ratio: 'match_first_image',
    })
    expect(sizeIssue('BFL', exact, false, true)).toBeUndefined()
    expect(sizeIssue('BFL', presets, true, false)).toBeUndefined()
    expect(sizeIssue('BFL', presets, false, false)).toBe('matchReference')
    for (const params of [
      { width: 1000 },
      { width: 400, height: 400 },
      { width: 2000, height: 200 },
      { width: 5000, height: 5000 },
      { width: 500.5, height: 600 },
    ]) {
      expect(sizeIssue('BFL', params, false, true)).toBe('fluxSize')
    }
  })
  it('counts Unicode code points in trimmed Wan prompts', () => {
    const prompt = '🌄'.repeat(5000)
    expect(exceedsWanPrompt('Tongyi-Qianwen', prompt + '  ')).toBe(false)
    expect(exceedsWanPrompt('Tongyi-Qianwen', prompt + 'a')).toBe(true)
    expect(exceedsWanPrompt('Gemini', prompt + 'a')).toBe(false)
  })
  it('uses the Wan separator, output area and reference-specific presets', () => {
    for (const size of ['4K', '4096*4096']) {
      expect(
        sizeIssue('Tongyi-Qianwen', { size }, false, false),
      ).toBeUndefined()
      expect(sizeIssue('Tongyi-Qianwen', { size }, true, false)).toBe('wanEdit')
    }
    for (const size of ['1280x720', '256*256', '4096*400', '8K']) {
      expect(sizeIssue('Tongyi-Qianwen', { size }, false, false)).toBe(
        'wanSize',
      )
    }
    expect(
      sizeIssue('Tongyi-Qianwen', { size: '1280*720' }, true, false),
    ).toBeUndefined()
    expect(
      sizeIssue('VolcEngine', { size: '1280x720' }, true, false),
    ).toBeUndefined()
  })
  it('compares active requests after refresh and separates charged non-delivery from an unknown outcome', () => {
    const draft = {
      ...initialDraft(null, models),
      prompt: 'test',
      params: { width: 1280, height: 720 },
    }
    const batch: ImageBatch = {
      ...draft,
      params: { height: 720, width: 1280 },
      id: 'f'.repeat(32),
      source: 'studio',
      model_name: model.name,
      provider: model.provider_name,
      request_id: 'abc12345',
      saved: true,
      images: [],
      state: 'running',
      error_code: null,
      created_at: '2026-12-17T00:00:00Z',
      chat_id: null,
      session_id: null,
    }
    expect(repeatWarning(draft, [batch])).toBe('alreadyPending')
    expect(
      repeatWarning({ ...draft, prompt: 'another' }, [batch]),
    ).toBeUndefined()
    expect(
      repeatWarning({ ...draft, image_ids: ['x'] }, [batch]),
    ).toBeUndefined()
    expect(
      repeatWarning(draft, [
        { ...batch, state: 'failed', error_code: 'provider_error' },
      ]),
    ).toBeUndefined()
    expect(
      repeatWarning(draft, [
        { ...batch, state: 'failed', error_code: 'delivery_failed' },
      ]),
    ).toBe('delivery_failed')
    expect(billingWarning({ state: 'unknown', error_code: null })).toBe(
      'unknown',
    )
    expect(
      billingWarning({ state: 'failed', error_code: 'outcome_unknown' }),
    ).toBe('unknown')
  })
})
