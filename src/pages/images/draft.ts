import type {
  ImageGenerationSpec,
  ImageParameter,
  TenantModel,
} from '@/api/llm-provider-types'
import type { ImageBatch, ImageRequest } from '@/api/image-generations'

export type ImageModel = TenantModel & { image_generation: ImageGenerationSpec }
export function canGenerate(model: TenantModel): model is ImageModel {
  const spec = model.image_generation
  return (
    model.effective_status === 'active' &&
    model.model_types.includes('image_generation') &&
    !!spec &&
    (spec.max_references !== 0 || Object.keys(spec.parameters).length > 0)
  )
}

export type Draft = Pick<
  ImageBatch,
  'prompt' | 'params' | 'image_ids' | 'mask_file_id' | 'model_id'
>
export function initialDraft(
  reference: string | null,
  models: ImageModel[],
): Draft {
  const valid = reference && /^[0-9a-f]{32}$/.test(reference)
  const first = valid
    ? (models.find((model) => model.image_generation.mask_encoding) ??
      models.find((model) => model.image_generation.max_references !== 0))
    : undefined
  return {
    prompt: '',
    params: {},
    image_ids: valid ? [reference] : [],
    mask_file_id: null,
    model_id: (first ?? models[0])?.id ?? '',
  }
}

export function visibleParameters(
  parameters: Record<string, ImageParameter>,
  layers: boolean,
  editing: boolean,
) {
  return Object.fromEntries(
    Object.entries(parameters).filter(([key]) => {
      if (editing && key === 'moderation') return false
      if (key === 'layer_decomposition_options') return layers
      if (layers && (key === 'background' || key === 'output_format'))
        return false
      return true
    }),
  )
}

// Replays use today's schema. Never forward stale parameters when switching providers.
export function selectedParameters(
  values: Record<string, unknown>,
  schema: Record<string, ImageParameter>,
) {
  const result: Record<string, unknown> = {}
  for (const [name, field] of Object.entries(schema)) {
    const value = values[name]
    if (value == null || value === '') continue
    if (field.type === 'object') {
      if (typeof value === 'object' && !Array.isArray(value)) {
        const children = selectedParameters(
          value as Record<string, unknown>,
          field.properties ?? {},
        )
        if (Object.keys(children).length) result[name] = children
      }
    } else result[name] = value
  }
  return result
}

// An interrupted POST might already have bought an image. Only a confirmed response releases that key.
export function createSubmissionKeys() {
  const pending = new Map<string, string>()
  return {
    request(draft: Draft): ImageRequest {
      const identity = JSON.stringify(draft)
      const request_id =
        pending.get(identity) ??
        Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
          byte.toString(16).padStart(2, '0'),
        ).join('')
      pending.set(identity, request_id)
      return { ...draft, request_id, source: 'studio' }
    },
    confirm(draft: Draft) {
      pending.delete(JSON.stringify(draft))
    },
  }
}
