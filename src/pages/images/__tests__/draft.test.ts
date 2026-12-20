import { describe, expect, it } from 'vitest'
import {
  billingWarning,
  exceedsWanPrompt,
  referenceLimits,
} from '@/components/image-editor/image-limits'
import type { ImageBatch } from '@/api/image-generations'
import type { TenantModel } from '@/api/llm-provider-types'
import {
  adaptDraft,
  artworkParameters,
  compactParameters,
  editArtwork,
  fitsReference,
  invalidParameter,
  modelSizeIssue,
  moveReference,
  replaceReferences,
  canGenerate,
  createSubmissionKeys,
  initialDraft,
  selectedParameters,
  sizeIssue,
  switchLayerMode,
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

describe('artwork and input identity', () => {
  const draft = {
    ...initialDraft(null, models),
    prompt: 'original',
    params: {
      size: 'auto',
      layer_decomposition: true,
      layer_decomposition_options: { max_images: 3 },
      moderation: 'auto',
      n: 5,
      quality: 'low',
    },
    image_ids: ['base', 'one', 'two'],
    mask_file_id: 'old selection',
  }
  it('picks a single candidate as the next base and leaves the supplied draft intact', () => {
    const next = editArtwork(draft, 'chosen', 'fresh')
    expect(next).toEqual({
      model_id: model.id,
      image_ids: ['chosen'],
      mask_file_id: 'fresh',
      prompt: '',
      params: { quality: 'low' },
    })
    expect(editArtwork(draft, 'chosen').mask_file_id).toBeNull()
    expect(draft.params.n).toBe(5)
    expect(draft.prompt).toBe('original')
    expect(draft.image_ids).toEqual(['base', 'one', 'two'])
  })
  it('keeps the selection on append and auxiliary reorders, never on another base', () => {
    const swapped = moveReference(draft.image_ids, 2, 1)
    expect(swapped).toEqual(['base', 'two', 'one'])
    expect(replaceReferences(draft, [...swapped, 'new']).mask_file_id).toBe(
      draft.mask_file_id,
    )
    expect(
      replaceReferences(draft, moveReference(swapped, 0, 1)).mask_file_id,
    ).toBeNull()
    expect(replaceReferences(draft, []).mask_file_id).toBeNull()
    expect(moveReference(draft.image_ids, -1, 2)).toBe(draft.image_ids)
    expect(moveReference(draft.image_ids, 2, 3)).toBe(draft.image_ids)
  })
  it('drops empty RHF groups without reporting a lost setting or omitting explicit zero and false', () => {
    expect(
      compactParameters({
        a: { mode: undefined },
        b: { nested: { seed: 0 } },
        c: false,
        d: '',
      }),
    ).toEqual({ b: { nested: { seed: 0 } }, c: false })
    const input = {
      ...draft,
      params: { size: '1536x1024', optimize_prompt_options: { mode: '' } },
    }
    expect(adaptDraft(input, models[0], model.provider_name)).toEqual({
      draft: { ...input, params: { size: '1536x1024' } },
      removed: [],
    })
  })
  it('preserves references across providers but not provider-specific settings, invalid enums or bounds', () => {
    const next = {
      ...models[1],
      image_generation: {
        ...models[1].image_generation,
        parameters: {
          seed: { type: 'integer' },
          safety_identifier: { type: 'string' },
          n: { type: 'integer', maximum: 3 },
          background: { type: 'string', enum: ['opaque'] },
          size: { type: 'string' },
        },
      },
    }
    const adapted = adaptDraft(
      {
        ...draft,
        params: {
          size: '1024x1024',
          seed: 0,
          safety_identifier: 'private',
          n: 5,
          background: 'auto',
        },
      },
      next,
      'Other',
    )
    expect(adapted.draft).toMatchObject({
      model_id: next.id,
      params: { size: '1024x1024' },
      mask_file_id: draft.mask_file_id,
      image_ids: draft.image_ids,
    })
    expect(adapted.draft.params).toEqual({ size: '1024x1024' })
    expect(adapted.removed).toEqual([
      'seed',
      'safety_identifier',
      'n',
      'background',
    ])
  })
})

describe('per-model controls', () => {
  const spec = {
    parameters: {
      size: { type: 'string' },
      background: { type: 'string' },
      output_format: { type: 'string' },
      layer_decomposition: { type: 'boolean' },
      layer_decomposition_options: {
        type: 'object',
        properties: {
          max_images: { type: 'integer', minimum: 2, maximum: 100 },
          text_recognition: { type: 'boolean' },
        },
      },
    },
    per_request: [],
    size_limits: {
      presets: ['auto'],
      min_pixels: 655360,
      max_pixels: 8294400,
      max_edge: 3840,
      max_ratio: 3,
      step: 16,
    },
    layer_limits: {
      sizes: ['1K', '2K', 'auto'],
      max_outputs: 100,
      default_max_outputs: 30,
    },
  }
  it('hides unverified provider-wide controls on old servers', () => {
    expect(
      artworkParameters(
        { ...spec, layer_limits: undefined },
        true,
        true,
        false,
      ),
    ).toEqual({ size: { type: 'string' }, output_format: { type: 'string' } })
    expect(artworkParameters(spec, false, true, false)).not.toHaveProperty(
      'layer_decomposition_options',
    )
    const schema = artworkParameters(spec, true, true, false)
    expect(Object.keys(schema)).toEqual([
      'size',
      'output_format',
      'layer_decomposition',
      'layer_decomposition_options',
    ])
    expect(schema.size.enum).toEqual(['1K', '2K', 'auto'])
    expect(spec.parameters.size).not.toHaveProperty('enum')
    for (const max_images of [1, 2.5, 101, '3']) {
      expect(
        invalidParameter(
          { layer_decomposition_options: { max_images } },
          schema,
        ),
      ).toBe('layer_decomposition_options')
    }
    expect(
      invalidParameter(
        {
          layer_decomposition_options: {
            max_images: 2,
            text_recognition: false,
          },
        },
        schema,
      ),
    ).toBeUndefined()
  })
  it('uses resolution presets for a split and pixel, ratio, edge and step limits for a generation', () => {
    for (const size of ['auto', '1024x1024', '3840x2160'])
      expect(modelSizeIssue(spec, { size })).toBeUndefined()
    for (const size of [
      '1K',
      '1025x1024',
      '3840x720',
      '640x640',
      '3840x3008',
      '4000x1472',
      '001024x1024',
      '1536*1024',
    ])
      expect(modelSizeIssue(spec, { size })).toBe('modelSize')
    expect(
      modelSizeIssue(spec, { layer_decomposition: true, size: '1024x1024' }),
    ).toBe('layerSize')
    expect(
      modelSizeIssue(spec, { layer_decomposition: true, size: '1K' }),
    ).toBeUndefined()
  })

  it('keeps pixel edits separate from split presets and the initial spending cap', () => {
    const normal = { size: '1024x1024', output_format: 'jpeg' }
    const split = switchLayerMode(spec, normal, true)
    expect(split.params).toEqual({
      output_format: 'jpeg',
      layer_decomposition: true,
      layer_decomposition_options: { max_images: 6 },
    })
    const back = switchLayerMode(
      spec,
      {
        ...split.params,
        size: '1K',
        layer_decomposition_options: { max_images: 3 },
      },
      false,
      split.previousSize,
    )
    expect(
      selectedParameters(
        back.params,
        artworkParameters(spec, false, true, false),
      ),
    ).toEqual(normal)
    expect(
      switchLayerMode(spec, back.params, true, back.previousSize).params,
    ).toMatchObject({
      size: '1K',
      layer_decomposition_options: { max_images: 3 },
    })
    expect(
      switchLayerMode(
        { ...spec, parameters: { size: { type: 'string' } } },
        {},
        true,
      ).params,
    ).toEqual({ layer_decomposition: true })
  })
})

it('applies split limits to known private files and leaves old file headers to the service', () => {
  const limits = {
    mime_types: ['image/png' as const],
    max_bytes: 80000,
    min_edge: 15,
    max_pixels: 36_000_000,
    min_pixels: 262144,
    max_ratio: 16,
  }
  const input = { mime_type: 'image/png', size: 100 }
  expect(fitsReference(input, limits)).toBe(true)
  expect(fitsReference({ ...input, mime_type: 'image/webp' }, limits)).toBe(
    false,
  )
  expect(fitsReference({ ...input, size: 80001 }, limits)).toBe(false)
  expect(fitsReference({ ...input, width: 512, height: 511 }, limits)).toBe(
    false,
  )
  expect(fitsReference({ ...input, width: 512, height: 512 }, limits)).toBe(
    true,
  )
})
