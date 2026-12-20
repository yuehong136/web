import { z } from 'zod'
import { apiClient, APIError } from '@/api/client'
import { layerCaption, layerOutput } from '@/api/image-artworks'
import { API_BASE_URL } from '@/constants'

const config = {
  baseURL: API_BASE_URL + '/api',
  cache: 'no-store',
  redirect: 'error',
} as const
const id = z.string().regex(/^[0-9a-f]{32}$/)
const digest = z.string().regex(/^[0-9a-f]{64}$/)
const revision = z.number().int().positive()
const stamp = z.string().datetime({ offset: true })
const fraction = z.number().min(0).max(1)
const boardId = z.enum(['square', 'wide', 'story'])
const role = z.enum(['headline', 'date', 'text'])
const templateRow = z.object({
  id,
  name: z.string().min(1).max(160),
  created_at: stamp,
  base_version_id: id,
  source_revision: revision,
  fields: z.array(role).min(1).max(24),
  protected_count: z.number().int().min(0).max(99),
  has_background: z.boolean(),
})
const templateField = z.strictObject({
  layer_id: id,
  role,
  added: z.boolean(),
  movable: z.boolean(),
  caption: layerCaption,
  overrides: z.partialRecord(boardId, z.string().min(1).max(8192)),
})
const binding = z
  .strictObject({
    schema_version: z.literal(1),
    id,
    name: templateRow.shape.name,
    engine: z.literal('template-1'),
    fields: z.array(templateField).min(1).max(24),
    protected_ids: z.array(id).max(99),
    boxes: z.record(
      boardId,
      z.record(
        id,
        z.strictObject({
          x: z.number(),
          y: z.number(),
          width: z.number().positive(),
          height: z.number().positive(),
        }),
      ),
    ),
  })
  .refine(
    ({ fields }) =>
      new Set(fields.map((field) => field.layer_id)).size === fields.length,
  )
export type ImageTemplate = z.infer<typeof templateRow>
export type TemplateField = z.infer<typeof templateField>
export type TemplateFieldInput = Pick<TemplateField, 'role' | 'movable'> &
  (
    | { layer_id: string; caption?: never }
    | { layer_id?: never; caption: TemplateField['caption'] }
  )
export type TemplateDesign = {
  name: string
  fields: TemplateFieldInput[]
  protected_ids: string[]
}
const offset = z.object({
  layer_id: id,
  x: fraction,
  y: fraction,
  scale: z.number().min(0.1).max(4),
})
const board = z.object({
  id: boardId,
  selected: z.boolean(),
  fit: z.enum(['cover', 'contain', 'solid', 'follow']),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  focus_x: fraction,
  focus_y: fraction,
  title: z.string().max(8192).nullable(),
  positions: z.array(offset).max(99),
})
const state = z.object({
  output: layerOutput.nullable(),
  locked: z.array(id).max(100),
  headline_id: id.nullable(),
  template: binding.optional(),
  boards: z
    .array(board)
    .length(3)
    .refine((items) => new Set(items.map((item) => item.id)).size === 3),
})
const summary = z.object({ id, revision, updated_at: stamp })
const draftSchema = summary.extend({
  state,
  base_version_id: id,
  candidate: z
    .object({
      id,
      batch_id: id.nullable(),
      state: z.enum([
        'queued',
        'running',
        'unknown',
        'failed',
        'succeeded',
        'removed',
        'invalid',
      ]),
      accepted: z.boolean(),
      stale: z.boolean(),
      provider: z.string().nullable(),
      model_name: z.string().nullable(),
    })
    .nullable(),
})
const result = z.object({
  artwork_id: id,
  draft_id: id,
  base_version_id: id,
  revision,
  background_batch_id: id.nullable(),
  template_id: id.optional(),
  boards: z.partialRecord(boardId, id),
  version_ids: z.array(id).min(1).max(3),
})

const proof = z.object({
  delivery: result.nullish(),
  revision,
  plan_digest: digest,
  can_publish: z.boolean(),
  deliverables: z.number().int().min(0).max(3),
  provider_calls: z.literal(0),
  estimated_cost_usd: z.literal(0),
  boards: z
    .array(
      z.object({
        id: boardId,
        width: revision,
        height: revision,
        selected: z.boolean(),
        png: z
          .string()
          .max(2_000_000)
          .regex(/^iVBORw0KGgo[A-Za-z0-9+/]+=*$/)
          .nullable(),
        warnings: z.array(z.string()),
        error: z.string().nullable(),
        issue_layer_id: id.optional(),
        positions: z
          .array(
            offset.extend({
              x: z.number(),
              y: z.number(),
              width: z.number().positive(),
              height: z.number().positive(),
            }),
          )
          .max(99),
      }),
    )
    .length(3),
})
const quote = z.object({
  revision,
  plan_id: id,
  plan_digest: digest,
  expires_at: stamp,
  board_ids: z.array(boardId).min(1).max(3),
  model_id: id,
  model_name: z.string(),
  provider: z.string(),
  params: z.object({
    size: z.literal('1024x1024'),
    output_format: z.literal('png'),
    n: z.literal(1).optional(),
    quality: z.literal('low').optional(),
  }),
  provider_calls: z.literal(1),
  billable_image_limit: z.literal(1),
  sent_images: z.literal(0),
  estimated_cost_usd: z.number().nonnegative().nullable(),
  estimated_cost_cny: z.number().nonnegative().nullable(),
  quote_kind: z.enum(['metered', 'unknown', 'per_image']),
})
export type BoardId = z.infer<typeof boardId>
export type LayoutBoard = z.infer<typeof board>
export type Placement = z.infer<typeof offset>
export type DraftState = z.infer<typeof state>
export type LayoutDraft = z.infer<typeof draftSchema>
export type LayoutProof = z.infer<typeof proof>
export type LayoutResult = z.infer<typeof result>
export type BackgroundQuote = z.infer<typeof quote>
export type BackgroundInput = { model_id: string; prompt: string }
export type Decision = 'review' | 'discard' | 'accept'

function invalid(): never {
  throw new APIError(502, 'INVALID_LAYOUT', 'Invalid layout response')
}
function checked<T extends z.ZodType>(schema: T, input: unknown) {
  const parsed = schema.safeParse(input)
  if (!parsed.success) return invalid()
  return parsed.data
}
function path(work: string, draft?: string) {
  return (
    '/v1/image-artworks/' +
    checked(id, work) +
    (draft === undefined ? '' : '/drafts/' + checked(id, draft))
  )
}
function conditional(draft: LayoutDraft) {
  return {
    ...config,
    headers: { 'If-Match': '"draft-' + draft.id + '-' + draft.revision + '"' },
  }
}
function readDraft(raw: unknown, base: string, expected?: string) {
  const data = checked(draftSchema, raw)
  if (data.base_version_id !== base || (expected && data.id !== expected))
    return invalid()
  return data
}
function selected(draft: LayoutDraft) {
  return draft.state.boards
    .filter((item) => item.selected)
    .map((item) => item.id)
}

function verifyDelivery(data: LayoutResult, work: string, draft: LayoutDraft) {
  const keys = selected(draft)
  if (
    data.artwork_id !== work ||
    data.template_id !== draft.state.template?.id ||
    data.base_version_id !== draft.base_version_id ||
    data.revision !== draft.revision ||
    data.draft_id !== draft.id ||
    data.version_ids.length !== keys.length ||
    Object.keys(data.boards).length !== keys.length ||
    new Set(data.version_ids).size !== keys.length ||
    data.background_batch_id !==
      (draft.candidate?.accepted ? draft.candidate.batch_id : null) ||
    keys.some((board, index) => data.boards[board] !== data.version_ids[index])
  )
    return invalid()
}

export const imageLayouts = {
  async templates(work: string, signal?: AbortSignal) {
    return checked(
      z.object({ items: z.array(templateRow).max(50) }),
      await apiClient.get<unknown>(path(work) + '/templates', {
        ...config,
        signal,
      }),
    ).items
  },
  async freeze(
    work: string,
    draft: LayoutDraft,
    design: TemplateDesign,
    request_id: string,
  ) {
    if (draft.state.template || (draft.candidate && !draft.candidate.accepted))
      return invalid()
    const data = checked(
      templateRow,
      await apiClient.post<unknown>(
        path(work) + '/templates',
        {
          ...design,
          request_id,
          draft_id: draft.id,
          revision: draft.revision,
        },
        config,
      ),
    )
    if (
      data.base_version_id !== draft.base_version_id ||
      data.source_revision !== draft.revision ||
      data.name !== design.name.trim() ||
      data.has_background !== !!draft.candidate?.accepted ||
      data.fields.join() !== design.fields.map((f) => f.role).join() ||
      data.protected_count !== design.protected_ids.length
    )
      return invalid()
    return data
  },
  async applyTemplate(
    work: string,
    template: ImageTemplate,
    request_id: string,
  ) {
    const data = readDraft(
      await apiClient.post<unknown>(
        path(work) + '/templates/' + checked(id, template.id) + '/drafts',
        {
          base_version_id: template.base_version_id,
          request_id,
        },
        config,
      ),
      template.base_version_id,
    )
    if (
      data.state.template?.id !== template.id ||
      data.state.template.name !== template.name
    )
      return invalid()
    return data
  },
  async deleteTemplate(work: string, template: string, request_id: string) {
    return checked(
      z.literal(true),
      await apiClient.delete<unknown>(
        path(work) + '/templates/' + checked(id, template),
        { ...config, headers: { 'Idempotency-Key': request_id } },
      ),
    )
  },
  async list(work: string, base: string, signal?: AbortSignal) {
    return checked(
      z.object({ items: z.array(summary).max(50) }),
      await apiClient.get<unknown>(path(work) + '/drafts', {
        ...config,
        params: { base_version_id: checked(id, base) },
        signal,
      }),
    ).items
  },
  async get(work: string, base: string, key: string, signal?: AbortSignal) {
    return readDraft(
      await apiClient.get<unknown>(path(work, key), { ...config, signal }),
      base,
      key,
    )
  },
  async create(
    work: string,
    base: string,
    content: DraftState,
    request_id: string,
    fork: boolean,
  ) {
    return readDraft(
      await apiClient.post<unknown>(
        path(work) + '/drafts',
        {
          request_id,
          base_version_id: base,
          state: content,
          fork,
        },
        config,
      ),
      base,
    )
  },
  async save(work: string, draft: LayoutDraft, content: DraftState) {
    return readDraft(
      await apiClient.patch<unknown>(
        path(work, draft.id),
        { state: content },
        conditional(draft),
      ),
      draft.base_version_id,
      draft.id,
    )
  },
  async remove(work: string, draft: LayoutDraft) {
    return checked(
      z.literal(true),
      await apiClient.delete<unknown>(path(work, draft.id), conditional(draft)),
    )
  },
  async proof(
    work: string,
    draft: LayoutDraft,
    candidate_id?: string,
    signal?: AbortSignal,
  ) {
    const data = checked(
      proof,
      await apiClient.post<unknown>(
        path(work, draft.id) + '/plans',
        {
          revision: draft.revision,
          candidate_id,
        },
        { ...config, signal, timeout: 90000 },
      ),
    )
    if (
      data.revision !== draft.revision ||
      data.deliverables !== selected(draft).length ||
      draft.state.boards.some(
        (board) =>
          !data.boards.some(
            (item) => item.id === board.id && item.selected === board.selected,
          ),
      ) ||
      (data.can_publish &&
        (!!candidate_id ||
          data.boards.some(
            (item) => item.selected && (!item.png || !!item.error),
          )))
    )
      return invalid()
    if (data.delivery) {
      if (!data.can_publish) return invalid()
      verifyDelivery(data.delivery, work, draft)
    }
    return data
  },
  async derive(
    work: string,
    draft: LayoutDraft,
    review: LayoutProof,
    request_id: string,
  ) {
    if (!review.can_publish || review.revision !== draft.revision)
      return invalid()
    const data = checked(
      result,
      await apiClient.post<unknown>(
        path(work) + '/derivations',
        {
          request_id,
          revision: draft.revision,
          draft_id: draft.id,
          plan_digest: review.plan_digest,
        },
        { ...config, timeout: 120000 },
      ),
    )
    verifyDelivery(data, work, draft)
    return data
  },
  async pack(work: string, version_ids: string[]) {
    return apiClient.post<Blob>(
      path(work) + '/export-packs',
      { version_ids },
      {
        ...config,
        timeout: 120000,
        readResponse: async (response) => {
          if (!response.ok)
            throw new APIError(response.status, 'PACK_FAILED', 'pack_failed')
          if (response.headers.get('Content-Type') !== 'application/zip')
            return invalid()
          const file = await response.blob()
          if (!file.size || file.size > 128 * 1024 * 1024) return invalid()
          return file
        },
      },
    )
  },
  async quote(work: string, draft: LayoutDraft, input: BackgroundInput) {
    const data = checked(
      quote,
      await apiClient.post<unknown>(
        path(work, draft.id) + '/background-plans',
        { ...input, revision: draft.revision },
        config,
      ),
    )
    if (
      data.revision !== draft.revision ||
      data.model_id !== input.model_id ||
      selected(draft).join() !== data.board_ids.join()
    )
      return invalid()
    return data
  },
  async approve(
    work: string,
    draft: LayoutDraft,
    input: BackgroundInput,
    offer: BackgroundQuote,
    request_id: string,
  ) {
    if (draft.revision !== offer.revision || input.model_id !== offer.model_id)
      return invalid()
    return checked(
      z.object({ batch_id: id }),
      await apiClient.post<unknown>(
        path(work, draft.id) + '/background-runs',
        {
          ...input,
          revision: draft.revision,
          plan_id: offer.plan_id,
          plan_digest: offer.plan_digest,
          request_id,
          max_calls: 1,
          confirm_unpriced: offer.quote_kind !== 'per_image',
        },
        config,
      ),
    )
  },
  async decide(work: string, draft: LayoutDraft, decision: Decision) {
    if (!draft.candidate) return invalid()
    return readDraft(
      await apiClient.post<unknown>(
        path(work, draft.id) + '/candidate',
        { candidate_id: draft.candidate.id, decision },
        conditional(draft),
      ),
      draft.base_version_id,
      draft.id,
    )
  },
}
