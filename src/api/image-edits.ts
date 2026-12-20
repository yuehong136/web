import { z } from 'zod'
import { apiClient, APIError } from '@/api/client'
import { imageUsageMetrics } from '@/api/image-usage-metrics'
import { API_BASE_URL } from '@/constants'

const config = {
  baseURL: API_BASE_URL + '/api',
  cache: 'no-store',
  redirect: 'error',
} as const
const id = z.string().regex(/^[a-f0-9]{32}$/)
const revision = z.number().int().positive()
const stamp = z.string().datetime({ offset: true })
export const GRID = 10000
export const MAX_EDITS = 6
export const MAX_MARKS = 12
const coord = z.number().int().min(0).max(GRID)
const point = z.object({ x: coord, y: coord })
const mark = z
  .object({
    kind: z.enum(['pin', 'arrow', 'box', 'brush', 'erase']),
    points: z.array(point).min(1).max(256),
    width: z.number().int().min(30).max(4000),
    note: z.string().max(1200),
  })
  .refine(({ kind, points, note }) => {
    const [a, b] = points
    if (kind === 'pin') return points.length === 1
    if (kind === 'box') return points.length === 2 && a.x < b.x && a.y < b.y
    if (kind === 'arrow')
      return points.length === 2 && (a.x !== b.x || a.y !== b.y)
    return kind !== 'erase' || !note
  })
const feather = z.number().int().min(0).max(64)
const task = z
  .object({
    id,
    version_id: id,
    mode: z.enum(['guide', 'strict']),
    feather_px: feather,
    marks: z.array(mark).max(MAX_MARKS),
    prompt: z.string().max(4000),
  })
  .refine(
    (row) =>
      (row.mode === 'strict' || row.feather_px === 0) &&
      row.marks.every((m) =>
        row.mode === 'guide'
          ? m.kind !== 'erase'
          : !['pin', 'arrow'].includes(m.kind),
      ),
  )
const state = z.object({
  model_id: id.nullable(),
  tasks: z.array(task).min(1).max(MAX_EDITS),
})
const item = z.object({
  id,
  run_id: id,
  task_id: id,
  version_id: id,
  batch_id: id.nullable(),
  state: z.enum([
    'waiting',
    'running',
    'ready',
    'accepted',
    'discarded',
    'failed',
    'unknown',
    'cancelled',
    'removed',
  ]),
  file_id: id.nullable(),
  accepted_version_id: id.nullable(),
  revision,
  stale: z.boolean(),
  error_code: z.string().nullable(),
  model_name: z.string(),
  created_at: stamp,
  original: task.nullable(),
})
const summary = z.object({ id, revision, updated_at: stamp })
const draft = summary.extend({
  artwork_id: id,
  base_version_id: id,
  state,
  files: z.record(id, id),
  items: z.array(item).max(MAX_EDITS),
})
const dimensions = z.tuple([revision, revision])
const entry = z.object({
  task_id: id,
  version_id: id,
  method: z.enum(['whole', 'markup', 'mask']),
  selected_pixels: revision.nullable(),
  feather_px: feather,
  mark_count: z.number().int().min(0).max(MAX_MARKS),
  size: dimensions,
  target: dimensions,
  overlap: z.boolean(),
  unknown_retry: z.boolean(),
  quote_kind: z.enum(['metered', 'unknown', 'per_image']),
  estimated_cost_usd: z.number().nonnegative().nullable(),
  estimated_cost_cny: z.number().nonnegative().nullable(),
  params: z.object({
    size: z.string(),
    quality: z.literal('low').optional(),
    n: z.literal(1).optional(),
    output_format: z.literal('png'),
  }),
  preview: z
    .string()
    .max(800000)
    .regex(/^iVBORw0KGgo[A-Za-z0-9+/]+=*$/),
})
const ledger = imageUsageMetrics.safeExtend({ draft_id: id })
const offer = z.object({
  plan_id: id,
  plan_digest: z.string().regex(/^[a-f0-9]{64}$/),
  expires_at: stamp,
  model_id: id,
  revision,
  provider: z.string(),
  model_name: z.string(),
  provider_calls: revision,
  sent_images: revision,
  billable_image_limit: revision,
  items: z.array(entry).min(1).max(MAX_EDITS),
})
const receipt = z.object({
  run_id: id,
  draft_id: id,
  revision,
  items: z.array(z.object({ id, task_id: id })).max(MAX_EDITS),
})
const decision = z.object({
  draft_id: id,
  decision: z.enum(['accept', 'discard', 'cancel']),
  item_ids: z.array(id).max(MAX_EDITS),
  version_ids: z.array(id).max(MAX_EDITS),
})
export type EditPoint = z.infer<typeof point>
export type EditMark = z.infer<typeof mark>
export type EditTask = z.infer<typeof task>
export type EditState = z.infer<typeof state>
export type EditItem = z.infer<typeof item>
export type EditDraft = z.infer<typeof draft>
export type EditPlan = z.infer<typeof offer>
export type EditDecision = z.infer<typeof decision>['decision']
export type EditConsent = {
  confirm_unpriced: boolean
  confirm_overlap: boolean
  confirm_unknown: boolean
}
export function editMethod(row: EditTask) {
  return row.mode === 'strict' ? 'mask' : row.marks.length ? 'markup' : 'whole'
}

function invalid(): never {
  throw new APIError(502, 'INVALID_EDITS', 'Invalid edit response')
}
function checked<T extends z.ZodType>(schema: T, value: unknown) {
  const parsed = schema.safeParse(value)
  if (!parsed.success) return invalid()
  return parsed.data
}
function path(work: string, key?: string) {
  return (
    '/v1/image-artworks/' +
    checked(id, work) +
    '/edits' +
    (key === undefined ? '' : '/' + checked(id, key))
  )
}
function conditional(row: EditDraft) {
  return {
    ...config,
    headers: { 'If-Match': '"edits-' + row.id + '-' + row.revision + '"' },
  }
}
function read(raw: unknown, work: string, base: string, key?: string) {
  const row = checked(draft, raw)
  const versions = new Map(row.state.tasks.map((t) => [t.id, t.version_id]))
  if (
    row.artwork_id !== work ||
    row.base_version_id !== base ||
    (key && row.id !== key) ||
    versions.size !== row.state.tasks.length ||
    row.state.tasks.some((t) => !row.files[t.version_id]) ||
    new Set(row.items.map((i) => i.task_id)).size !== row.items.length ||
    row.items.some(
      (i) =>
        versions.get(i.task_id) !== i.version_id ||
        (i.state === 'ready') !== !!i.file_id ||
        (i.original &&
          (i.original.version_id !== i.version_id ||
            i.original.id !== i.task_id)),
    )
  )
    return invalid()
  return row
}
function targets(row: EditDraft, keys: string[]) {
  if (
    !keys.length ||
    new Set(keys).size !== keys.length ||
    keys.some((key) => !row.state.tasks.some((t) => t.id === key))
  )
    return invalid()
  return keys.map((task_id) => ({
    task_id,
    previous_id: row.items.find((i) => i.task_id === task_id)?.id ?? null,
  }))
}
function verify(row: EditDraft, keys: string[], data: EditPlan) {
  if (
    data.revision !== row.revision ||
    data.model_id !== row.state.model_id ||
    [
      data.provider_calls,
      data.billable_image_limit,
      data.sent_images,
      data.items.length,
    ].some((n) => n !== keys.length) ||
    data.items.some((e, index) => {
      const t = row.state.tasks.find((t) => t.id === keys[index])
      return (
        !t ||
        t.id !== e.task_id ||
        t.version_id !== e.version_id ||
        e.method !== editMethod(t) ||
        e.mark_count !== t.marks.length ||
        e.feather_px !== t.feather_px ||
        (e.method === 'mask'
          ? e.selected_pixels === null ||
            e.selected_pixels >= e.size[0] * e.size[1]
          : e.selected_pixels !== null) ||
        e.target.join('x') !== e.params.size ||
        (row.items.find((i) => i.task_id === t.id)?.state === 'unknown') !==
          e.unknown_retry ||
        (e.quote_kind === 'per_image' &&
          e.estimated_cost_usd === null &&
          e.estimated_cost_cny === null)
      )
    })
  )
    return invalid()
}

export const imageEdits = {
  async list(work: string, base: string, signal?: AbortSignal) {
    return checked(
      z.object({ items: z.array(summary).max(50) }),
      await apiClient.get<unknown>(path(work), {
        ...config,
        params: { base_version_id: checked(id, base) },
        signal,
      }),
    ).items
  },
  async usage(work: string, key: string, signal?: AbortSignal) {
    const metrics = checked(
      ledger,
      await apiClient.get<unknown>(path(work, key) + '/usage', {
        ...config,
        signal,
      }),
    )
    if (metrics.draft_id !== key) return invalid()
    return metrics
  },
  async get(work: string, base: string, key: string, signal?: AbortSignal) {
    return read(
      await apiClient.get<unknown>(path(work, key), { ...config, signal }),
      work,
      base,
      key,
    )
  },
  async create(
    work: string,
    base: string,
    content: EditState,
    request_id: string,
    fork: boolean,
  ) {
    return read(
      await apiClient.post<unknown>(
        path(work),
        { request_id, base_version_id: base, state: content, fork },
        config,
      ),
      work,
      base,
    )
  },
  async save(row: EditDraft, content: EditState) {
    return read(
      await apiClient.patch<unknown>(
        path(row.artwork_id, row.id),
        { state: content },
        conditional(row),
      ),
      row.artwork_id,
      row.base_version_id,
      row.id,
    )
  },
  async remove(row: EditDraft) {
    return checked(
      z.literal(true),
      await apiClient.delete<unknown>(
        path(row.artwork_id, row.id),
        conditional(row),
      ),
    )
  },
  async plan(row: EditDraft, keys: string[]) {
    const data = checked(
      offer,
      await apiClient.post<unknown>(
        path(row.artwork_id, row.id) + '/plans',
        {
          revision: row.revision,
          targets: targets(row, keys),
        },
        { ...config, timeout: 90000 },
      ),
    )
    verify(row, keys, data)
    return data
  },
  async run(
    row: EditDraft,
    plan: EditPlan,
    consent: EditConsent,
    request_id: string,
  ) {
    const keys = plan.items.map((i) => i.task_id)
    verify(row, keys, plan)
    if (
      plan.items.some(
        (e) =>
          (!consent.confirm_unpriced && e.quote_kind !== 'per_image') ||
          (!consent.confirm_overlap && e.overlap) ||
          (!consent.confirm_unknown && e.unknown_retry),
      )
    )
      return invalid()
    const data = checked(
      receipt,
      await apiClient.post<unknown>(
        path(row.artwork_id, row.id) + '/runs',
        {
          request_id,
          revision: row.revision,
          plan_id: plan.plan_id,
          plan_digest: plan.plan_digest,
          max_calls: keys.length,
          targets: targets(row, keys),
          ...consent,
        },
        config,
      ),
    )
    if (
      data.draft_id !== row.id ||
      data.revision !== row.revision ||
      data.items.map((i) => i.task_id).join() !== keys.join() ||
      new Set(data.items.map((i) => i.id)).size !== keys.length
    )
      return invalid()
    return data
  },
  async decide(
    row: EditDraft,
    action: EditDecision,
    item_ids: string[],
    accept_original: boolean,
    request_id: string,
  ) {
    const data = checked(
      decision,
      await apiClient.post<unknown>(
        path(row.artwork_id, row.id) + '/decisions',
        {
          request_id,
          revision: row.revision,
          item_ids,
          decision: action,
          accept_original,
        },
        { ...config, timeout: 90000 },
      ),
    )
    if (
      data.draft_id !== row.id ||
      data.decision !== action ||
      data.item_ids.join() !== item_ids.join() ||
      data.version_ids.length !== (action === 'accept' ? item_ids.length : 0) ||
      new Set(data.version_ids).size !== data.version_ids.length
    )
      return invalid()
    return data
  },
}
