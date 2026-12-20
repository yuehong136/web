import { z } from 'zod'
import { apiClient, APIError } from '@/api/client'
import { layoutProofBoard } from '@/api/image-layouts'
import { API_BASE_URL } from '@/constants'

const config = {
  baseURL: API_BASE_URL + '/api',
  cache: 'no-store',
  redirect: 'error',
} as const
const id = z.string().regex(/^[0-9a-f]{32}$/)
const digest = z.string().regex(/^[0-9a-f]{64}$/)
const positive = z.number().int().positive()
const stamp = z.string().datetime({ offset: true })
const name = z.string().min(1).max(160)
export const seriesSizes = {
  square: [1080, 1080],
  wide: [1920, 1080],
  story: [1080, 1920],
} as const
const format = z.enum(['square', 'wide', 'story'])
export const seriesFormats = format.options
export const assetRoles = [
  'original',
  'product',
  'background',
  'style',
  'composition',
] as const
const role = z.enum(assetRoles)
const text = z.string().max(8192)
const unique = (ids: string[]) => new Set(ids).size === ids.length
const selected = z.array(format).max(3).refine(unique)
const placement = z.strictObject({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  scale: z.number().min(0.1).max(4),
})
const changes = z.strictObject({
  values: z.record(id, text),
  positions: z.record(id, placement),
  visibility: z.record(id, z.boolean()),
})
const row = changes.extend({
  id,
  alias: name,
  selected,
  overrides: z.partialRecord(format, changes),
  background_id: id.nullable(),
  products: z.record(id, id),
})
const sheet = z.strictObject({
  schema_version: z.literal(1),
  name,
  rows: z
    .array(row)
    .min(1)
    .max(10)
    .refine((rows) => unique(rows.map((r) => r.id))),
})
const summary = z.object({
  id,
  template_id: id,
  name,
  count: positive.max(10),
  updated_at: stamp,
  revision: positive,
})
const asset = z.object({
  id,
  artwork_id: id,
  title: z.string(),
  version_id: id,
  number: positive,
  thumbnail_file_id: id.nullish(),
  layer_id: id.nullable(),
  role,
  digest,
})
const runSummary = z.object({
  id,
  revision: positive,
  state: z.enum(['queued', 'running', 'complete', 'partial', 'failed']),
  created_at: stamp,
})
const field = z.object({
  id,
  role: z.enum(['headline', 'date', 'text']),
  value: text,
  overrides: z.partialRecord(format, text),
  movable: z.boolean(),
})
const series = z
  .object({
    id,
    template_id: id,
    template_name: name,
    artwork_id: id,
    base_version_id: id,
    revision: positive,
    updated_at: stamp,
    fields: z.array(field).min(1).max(24),
    protected_count: z.number().int().min(0).max(99),
    layered: z.boolean(),
    has_background: z.boolean(),
    objects: z
      .array(z.object({ id, z_index: positive.max(99), visible: z.boolean() }))
      .max(99),
    sheet,
    runs: z.array(runSummary).max(50),
  })
  .refine((data) =>
    unique([...data.fields, ...data.objects].map((item) => item.id)),
  )
const free = { provider_calls: z.literal(0), estimated_cost_usd: z.literal(0) }
const proof = z.object({
  ...free,
  row_id: id,
  ticket: z.string().min(32).max(2048),
  valid_seconds: positive,
  boards: z
    .array(layoutProofBoard)
    .length(3)
    .refine(
      (boards) =>
        unique(boards.map((b) => b.id)) &&
        boards.every((b) => dimensions(b) && !!(b.png || b.error)),
    ),
})
function dimensions(b: { id: SeriesFormat; width: number; height: number }) {
  const [w, h] = seriesSizes[b.id]
  return b.width === w && b.height === h
}
const delivered = z
  .object({
    id: format,
    version_id: id,
    number: positive,
    sha256: digest,
    width: positive,
    height: positive,
    warnings: z.array(z.string()),
    reused: z.boolean(),
    available: z.boolean(),
  })
  .refine(dimensions)
const receipt = z
  .object({
    id,
    alias: name,
    selected: selected.refine((values) => values.length > 0),
    attempts: z.number().int().nonnegative(),
    state: z.enum(['queued', 'running', 'complete', 'failed']),
    error: z.string().nullable(),
    outputs: z.array(delivered).max(3),
  })
  .refine((item) =>
    item.state === 'complete'
      ? item.outputs.length === item.selected.length &&
        item.selected.every((f) => item.outputs.some((o) => o.id === f)) &&
        !item.error
      : !item.outputs.length && (item.state === 'failed') === !!item.error,
  )
const run = runSummary
  .extend({
    ...free,
    items: z.array(receipt).min(1).max(10),
    manifest_digest: digest,
  })
  .refine((data) => {
    const states = new Set(data.items.map((i) => i.state))
    if (
      !unique(data.items.map((r) => r.id)) ||
      !unique(data.items.flatMap((r) => r.outputs.map((o) => o.version_id)))
    )
      return false
    if (states.has('running')) return data.state === 'running'
    if (states.has('queued')) return data.state === 'queued'
    return (
      data.state ===
      (states.size === 2
        ? 'partial'
        : states.has('failed')
          ? 'failed'
          : 'complete')
    )
  })

export type SeriesFormat = z.infer<typeof format>
export type SeriesRow = z.infer<typeof row>
export type SeriesChanges = z.infer<typeof changes>
export type SeriesPlacement = z.infer<typeof placement>
export type SeriesSheet = z.infer<typeof sheet>
export type ImageSeries = z.infer<typeof series>
export type SeriesSummary = z.infer<typeof summary>
export type SeriesProof = z.infer<typeof proof>
export type SeriesBoard = SeriesProof['boards'][number]
export type SeriesRun = z.infer<typeof run>
export type SeriesOutput = z.infer<typeof delivered>
export type ProjectAsset = z.infer<typeof asset>
export type AssetInput = Pick<
  ProjectAsset,
  'artwork_id' | 'version_id' | 'layer_id' | 'role'
>

function invalid(): never {
  throw new APIError(502, 'INVALID_SERIES', 'Invalid series response')
}
function check<T extends z.ZodType>(schema: T, value: unknown) {
  const result = schema.safeParse(value)
  return result.success ? result.data : invalid()
}
function root(work: string) {
  return '/v1/image-artworks/' + check(id, work)
}
function path(work: string, key?: string) {
  return (
    root(work) + '/series' + (key === undefined ? '' : '/' + check(id, key))
  )
}
function runPath(work: string, key: string, runId: string) {
  return path(work, key) + '/runs/' + check(id, runId)
}
function read(raw: unknown, work: string, key?: string) {
  const data = check(series, raw)
  if (data.artwork_id !== work || (key && key !== data.id)) return invalid()
  return data
}
function receiptFor(raw: unknown, runId: string) {
  const result = check(run, raw)
  return result.id === runId ? result : invalid()
}
function match(revision: number) {
  return { 'If-Match': '"series-' + check(positive, revision) + '"' }
}

export const imageSeries = {
  async list(work: string, signal?: AbortSignal) {
    return check(
      z.object({ items: z.array(summary).max(50) }),
      await apiClient.get<unknown>(path(work), { ...config, signal }),
    ).items
  },
  async get(work: string, key: string, signal?: AbortSignal) {
    return read(
      await apiClient.get<unknown>(path(work, key), { ...config, signal }),
      work,
      key,
    )
  },
  async create(
    work: string,
    template_id: string,
    request_id: string,
    copy?: SeriesSheet,
  ) {
    const data = read(
      await apiClient.post<unknown>(
        path(work),
        { template_id, request_id, sheet: copy },
        config,
      ),
      work,
    )
    return data.template_id === template_id ? data : invalid()
  },
  async save(previous: ImageSeries, next: SeriesSheet, signal?: AbortSignal) {
    const work = previous.artwork_id
    const data = read(
      await apiClient.patch<unknown>(
        path(work, previous.id),
        { sheet: next },
        { ...config, signal, headers: match(previous.revision) },
      ),
      work,
      previous.id,
    )
    if (
      data.template_id !== previous.template_id ||
      data.revision < previous.revision ||
      data.revision > previous.revision + 1
    )
      return invalid()
    return data
  },
  async remove(work: string, item: SeriesSummary, requestId: string) {
    return check(
      z.literal(true),
      await apiClient.delete<unknown>(path(work, item.id), {
        ...config,
        headers: { ...match(item.revision), 'Idempotency-Key': requestId },
      }),
    )
  },
  async plan(
    work: string,
    key: string,
    revision: number,
    row_id: string,
    signal?: AbortSignal,
  ) {
    const data = check(
      proof,
      await apiClient.post<unknown>(
        path(work, key) + '/plans',
        { revision, row_id },
        { ...config, timeout: 120000, signal },
      ),
    )
    return data.row_id === row_id ? data : invalid()
  },
  async start(
    current: ImageSeries,
    plans: Record<string, string>,
    request_id: string,
  ) {
    const wanted = current.sheet.rows.filter((r) => r.selected.length)
    if (
      !wanted.length ||
      wanted.length !== Object.keys(plans).length ||
      wanted.some((r) => !plans[r.id])
    )
      return invalid()
    const data = check(
      run,
      await apiClient.post<unknown>(
        path(current.artwork_id, current.id) + '/runs',
        { revision: current.revision, plans, request_id, max_calls: 0 },
        config,
      ),
    )
    if (
      data.revision !== current.revision ||
      wanted.length !== data.items.length ||
      wanted.some((r) => {
        const item = data.items.find((i) => i.id === r.id)
        return (
          !item ||
          item.selected.length !== r.selected.length ||
          r.selected.some((f) => !item.selected.includes(f))
        )
      })
    )
      return invalid()
    return data
  },
  async status(work: string, key: string, runId: string, signal?: AbortSignal) {
    return receiptFor(
      await apiClient.get<unknown>(runPath(work, key, runId), {
        ...config,
        signal,
      }),
      runId,
    )
  },
  async retry(
    work: string,
    key: string,
    runId: string,
    row_id: string,
    request_id: string,
  ) {
    return receiptFor(
      await apiClient.post<unknown>(
        runPath(work, key, runId) + '/retry',
        { row_id, request_id, max_calls: 0 },
        config,
      ),
      runId,
    )
  },
  async pack(
    work: string,
    key: string,
    result: SeriesRun,
    version_ids: string[],
    kind: 'zip' | 'png',
  ) {
    const available = new Set(
      result.items.flatMap((i) =>
        i.outputs.filter((o) => o.available).map((o) => o.version_id),
      ),
    )
    if (
      !unique(version_ids) ||
      !version_ids.length ||
      version_ids.some((v) => !available.has(v)) ||
      (kind === 'png' && version_ids.length !== 1)
    )
      return invalid()
    return apiClient.post<Blob>(
      runPath(work, key, result.id) + '/export-packs',
      { manifest_digest: result.manifest_digest, version_ids, format: kind },
      {
        ...config,
        timeout: 120000,
        readResponse: async (response) => {
          if (!response.ok)
            throw new APIError(
              response.status,
              'SERIES_EXPORT',
              response.status === 409 ? 'export_changed' : 'pack_failed',
            )
          if (
            response.headers.get('Content-Type') !==
            (kind === 'zip' ? 'application/zip' : 'image/png')
          )
            return invalid()
          const blob = await response.blob()
          if (!blob.size || blob.size > 128 * 1024 * 1024 + 65536)
            return invalid()
          return blob
        },
      },
    )
  },
  async assets(work: string, signal?: AbortSignal) {
    return check(
      z.object({ items: z.array(asset).max(50) }),
      await apiClient.get<unknown>(root(work) + '/project-assets', {
        ...config,
        signal,
      }),
    ).items
  },
  async pin(work: string, input: AssetInput, request_id: string) {
    const value = check(
      asset,
      await apiClient.post<unknown>(
        root(work) + '/project-assets',
        { ...input, request_id },
        config,
      ),
    )
    if (
      value.version_id !== input.version_id ||
      value.artwork_id !== input.artwork_id ||
      value.layer_id !== input.layer_id ||
      value.role !== input.role
    )
      return invalid()
    return value
  },
  async unpin(work: string, key: string, requestId: string) {
    return check(
      z.literal(true),
      await apiClient.delete<unknown>(
        root(work) + '/project-assets/' + check(id, key),
        { ...config, headers: { 'Idempotency-Key': requestId } },
      ),
    )
  },
}
