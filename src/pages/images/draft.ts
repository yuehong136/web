import isEqual from 'lodash/isEqual'
import { billingWarning } from '@/components/image-editor/image-limits'
import { isImagePending } from '@/api/image-generations'
import { createSubmissionIds } from '@/lib/submission-ids'
import type {
  ImageGenerationSpec,
  ImageParameter,
  ImageReferenceLimits,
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
> &
  Pick<ImageRequest, 'artwork_context'>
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
      if (layers && key === 'background') return false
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

// A dedicated edit starts with exactly the artwork the person chose.
// Auxiliary references, the old prompt and its mask stay in the recoverable draft.
export function editArtwork(
  draft: Draft,
  fileId: string,
  mask: string | null = null,
): Draft {
  const params = { ...draft.params }
  delete params.layer_decomposition
  delete params.layer_decomposition_options
  delete params.moderation
  // Picking one candidate should not silently multiply the next edit's cost.
  delete params.n
  if (params.size === 'auto' && draft.params.layer_decomposition)
    delete params.size
  return {
    ...draft,
    prompt: '',
    params,
    image_ids: [fileId],
    mask_file_id: mask,
  }
}

export function moveReference(ids: string[], from: number, to: number) {
  if (
    from === to ||
    from < 0 ||
    to < 0 ||
    from >= ids.length ||
    to >= ids.length
  )
    return ids
  const next = [...ids]
  next.splice(to, 0, ...next.splice(from, 1))
  return next
}

export function replaceReferences(draft: Draft, ids: string[]): Draft {
  return {
    ...draft,
    image_ids: ids,
    mask_file_id:
      ids[0] && ids[0] === draft.image_ids[0] ? draft.mask_file_id : null,
  }
}

export function modelSizeIssue(
  spec: ImageGenerationSpec,
  params: Draft['params'],
) {
  const size = params.size
  if (size == null || size === '') return
  if (typeof size !== 'string') return 'invalid_parameters'
  if (params.layer_decomposition === true) {
    if (!spec.layer_limits?.sizes.includes(size)) return 'layerSize'
    return
  }
  const rule = spec.size_limits
  if (!rule || rule.presets.includes(size)) return
  const match = /^([1-9][0-9]{1,4})x([1-9][0-9]{1,4})$/.exec(size)
  if (!match) return 'modelSize'
  const w = Number(match[1])
  const h = Number(match[2])
  if (
    w * h < rule.min_pixels ||
    w * h > rule.max_pixels ||
    Math.max(w, h) > rule.max_ratio * Math.min(w, h) ||
    (rule.max_edge != null && Math.max(w, h) > rule.max_edge) ||
    w % rule.step ||
    h % rule.step
  )
    return 'modelSize'
  return undefined
}

// Pixel dimensions and split presets belong to different controls. Preserve
// each choice while toggling, without adding UI state to a paid request.
export function switchLayerMode(
  spec: ImageGenerationSpec,
  values: Draft['params'],
  enabled: boolean,
  otherSize?: string,
) {
  const params = compactParameters(values)
  const previousSize = typeof params.size === 'string' ? params.size : ''
  if (enabled) {
    params.layer_decomposition = true
    const budget =
      spec.parameters.layer_decomposition_options?.properties?.max_images
    if (budget && spec.layer_limits && !params.layer_decomposition_options) {
      // Start below the vendor default for models that bill per layer.
      const max = Math.min(6, spec.layer_limits.default_max_outputs)
      if (validValue(budget, max))
        params.layer_decomposition_options = { max_images: max }
    }
  } else {
    delete params.layer_decomposition
  }
  if (otherSize != null) params.size = otherSize
  if (!params.size || modelSizeIssue(spec, params)) delete params.size
  return { params, previousSize }
}

function validValue(field: ImageParameter, value: unknown): boolean {
  if (field.type === 'object') {
    return (
      !!value &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      Object.entries(value).every(([key, item]) => {
        const nested = field.properties?.[key]
        return !!nested && validValue(nested, item)
      })
    )
  }
  if (field.type === 'integer' || field.type === 'number') {
    return (
      typeof value === 'number' &&
      Number.isFinite(value) &&
      (field.type !== 'integer' || Number.isInteger(value)) &&
      (field.minimum == null || value >= field.minimum) &&
      (field.maximum == null || value <= field.maximum)
    )
  }
  if (field.type === 'boolean') return typeof value === 'boolean'
  return (
    typeof value === 'string' &&
    (!field.enum || field.enum.includes(value)) &&
    (field.maxLength == null || value.length <= field.maxLength)
  )
}

export function invalidParameter(
  params: Draft['params'],
  schema: ImageGenerationSpec['parameters'],
) {
  return Object.keys(params).find(
    (key) => !schema[key] || !validValue(schema[key], params[key]),
  )
}

// When a different provider uses the same name it may mean something else
// (e.g. seed, safety identifier). Only carry portable controls between them.
const portable = new Set([
  'n',
  'size',
  'background',
  'output_format',
  'aspect_ratio',
])
// Unmounted RHF controls can leave empty objects behind after a popover is
// opened. Preserve zeros, explicit false values and unknown legacy fields.
export function compactParameters(values: Draft['params']) {
  const params: Draft['params'] = {}
  for (const [name, value] of Object.entries(values)) {
    if (value == null || value === '') continue
    if (typeof value === 'object' && !Array.isArray(value)) {
      const group = compactParameters(value as Draft['params'])
      if (Object.keys(group).length) params[name] = group
    } else params[name] = value
  }
  return params
}

export function adaptDraft(
  draft: Draft,
  target: ImageModel,
  fromProvider: string | undefined,
) {
  const spec = target.image_generation
  const params: Draft['params'] = {}
  const removed: string[] = []
  for (const [name, value] of Object.entries(compactParameters(draft.params))) {
    const field = spec.parameters[name]
    if (
      !field ||
      !validValue(field, value) ||
      (fromProvider !== target.provider_name && !portable.has(name)) ||
      (name.startsWith('layer_decomposition') && !spec.layer_limits)
    ) {
      removed.push(name)
    } else {
      params[name] = value
    }
  }
  if (
    modelSizeIssue(spec, params) ||
    (target.provider_name === 'Tongyi-Qianwen' &&
      sizeIssue(target.provider_name, params, !!draft.image_ids.length, false))
  ) {
    removed.push('size')
    delete params.size
  }
  return { draft: { ...draft, model_id: target.id, params }, removed }
}

export function artworkParameters(
  spec: ImageGenerationSpec | undefined,
  layers: boolean,
  editing: boolean,
  exact: boolean,
) {
  const schema = visibleParameters(
    spec?.parameters ?? {},
    layers,
    editing,
    exact,
  )
  // Older servers exposed a provider-wide switch. Do not offer an unverified
  // multi-output operation until the server declares the selected model's limits.
  if (!spec?.layer_limits) {
    delete schema.layer_decomposition
    delete schema.layer_decomposition_options
  } else if (layers && schema.size) {
    schema.size = { ...schema.size, enum: spec.layer_limits.sizes }
  }
  return schema
}

export function fitsReference(
  file: { mime_type: string; size: number; width?: number; height?: number },
  limits: ImageReferenceLimits,
) {
  if (
    file.size > limits.max_bytes ||
    !limits.mime_types.some((type) => type === file.mime_type)
  )
    return false
  if (!file.width || !file.height) return true
  const { width: w, height: h } = file
  return (
    Math.min(w, h) >= limits.min_edge &&
    w * h >= limits.min_pixels &&
    w * h <= limits.max_pixels &&
    Math.max(w, h) <= limits.max_ratio * Math.min(w, h)
  )
}
