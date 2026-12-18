import isEqual from 'lodash/isEqual'
import { billingWarning } from '@/components/image-editor/image-limits'
import { isImagePending } from '@/api/image-generations'
import { createSubmissionIds } from '@/lib/submission-ids'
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
  exact = false,
) {
  return Object.fromEntries(
    Object.entries(parameters).filter(([key]) => {
      if (parameters.resolution && parameters.width && parameters.height) {
        if (key === 'width' || key === 'height') return exact
        if (key === 'resolution' || key === 'aspect_ratio') return !exact
      }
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

function fits(width: number, height: number, min: number, max: number) {
  const area = width * height
  return (
    area >= min &&
    area <= max &&
    Math.max(width, height) <= 8 * Math.min(width, height)
  )
}

export function sizeIssue(
  provider: string,
  params: Draft['params'],
  editing: boolean,
  exact: boolean,
) {
  if (provider === 'BFL') {
    if (exact) {
      const valid = (v: unknown): v is number =>
        typeof v === 'number' && Number.isInteger(v) && v >= 177 && v <= 11600
      if (
        !valid(params.width) ||
        !valid(params.height) ||
        !fits(params.width, params.height, 250000, 16822272)
      )
        return 'fluxSize'
    } else if (
      !editing &&
      [params.resolution, params.aspect_ratio].includes('match_first_image')
    )
      return 'matchReference'
  }
  if (provider === 'Tongyi-Qianwen' && params.size) {
    const size = String(params.size)
    if (size === '1K' || size === '2K' || (!editing && size === '4K'))
      return undefined
    const match = /^([1-9][0-9]{2,4})\*([1-9][0-9]{2,4})$/.exec(size)
    if (
      !match ||
      !fits(
        Number(match[1]),
        Number(match[2]),
        768 ** 2,
        (editing ? 2048 : 4096) ** 2,
      )
    )
      return editing ? 'wanEdit' : 'wanSize'
  }
  return undefined
}

// Compare the actual payload, independent of object key order. Read only the
// user's current gallery, so a reload needs no local copy of a prompt or mask.
export function repeatWarning(draft: Draft, batches: ImageBatch[]) {
  const match = batches.find(
    (batch) =>
      (isImagePending(batch) || billingWarning(batch)) &&
      batch.model_id === draft.model_id &&
      batch.prompt === draft.prompt &&
      batch.mask_file_id === draft.mask_file_id &&
      isEqual(batch.image_ids, draft.image_ids) &&
      isEqual(batch.params, draft.params),
  )
  return match && (billingWarning(match) ?? 'alreadyPending')
}

export function createSubmissionKeys() {
  const keys = createSubmissionIds<Draft>()
  return {
    request(draft: Draft): ImageRequest {
      return { ...draft, request_id: keys.request(draft), source: 'studio' }
    },
    confirm: keys.confirm,
  }
}
