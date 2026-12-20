import { z } from 'zod'
import { apiClient, APIError } from '@/api/client'
import { API_BASE_URL } from '@/constants'

const id = z.string().regex(/^[a-f0-9]{32}$/)
const stamp = z.string().datetime({ offset: true })
const count = z.number().int().nonnegative()
const dimension = count.min(1).max(32768)
const cursor = z.string().min(1).max(1024).nullable()
const fontKey = z.string().regex(/^[a-z0-9_-]{1,64}$/)
const offset = z.number().min(-32768).max(32768)
const scale = z.number().min(0.01).max(16)
const caps = z.object({
  enabled: z.boolean(),
  write: z.boolean().optional().default(false),
  schema_versions: z.array(z.number()),
  compose: z.boolean(),
  layouts: z.boolean().optional(),
  templates: z.boolean().optional(),
  series: z.boolean().optional(),
  project_assets: z.boolean().optional(),
  background: z.boolean().optional(),
  edits: z.boolean().optional(),
  text_suggestions: z.boolean().optional(),
  render_formats: z.array(z.string()),
  max_manifest_bytes: count,
  fonts: z
    .array(z.object({ key: fontKey, family: z.string().min(1).max(100) }))
    .default([]),
})
const operation = z.enum([
  'generate',
  'edit',
  'mask',
  'split',
  'compose',
  'import',
])
const input = z.object({
  role: z.enum(['base', 'reference']),
  file_id: id,
  version_id: id.nullable(),
})
const transform = z.strictObject({
  dx: offset,
  dy: offset,
  scale_x: scale,
  scale_y: scale,
  rotate_deg: z.number().min(-180).max(180),
})
export const layerCaption = z.strictObject({
  value: z
    .string()
    .min(1)
    .max(8192)
    .refine((value) => !!value.trim() && Array.from(value).length <= 4096),
  font_key: fontKey,
  size_px: count.min(1).max(2048),
  line_height_px: count.min(1).max(4096),
  color: z.string().regex(/^#[\da-fA-F]{6}$/),
  align: z.enum(['left', 'center', 'right']),
})
const layer = z.strictObject({
  layer_id: id,
  source_file_id: id,
  source_width: dimension,
  source_height: dimension,
  bounds: z.array(count).length(4),
  visible: z.boolean(),
  opacity: z.number().min(0).max(1),
  z_index: count.max(99),
  mode: z.enum(['text', 'raster']),
  text: layerCaption.optional(),
  transform,
})
export const layerOutput = z
  .strictObject({
    kind: z.literal('layers'),
    canvas: z.strictObject({
      width: dimension,
      height: dimension,
      unit: z.literal('px'),
      color_space: z.literal('srgb'),
    }),
    layers: z.array(layer).min(2).max(100),
  })
  .refine(({ canvas, layers }) => {
    const { width, height } = canvas
    const depths = new Set(layers.map((item) => item.z_index))
    if (
      !depths.has(0) ||
      depths.size !== layers.length ||
      new Set(layers.map((item) => item.layer_id)).size !== layers.length ||
      width * height > 36_000_000
    )
      return false
    let total = 0
    let characters = 0
    return layers.every((item) => {
      const [x, y, r, b] = item.bounds
      const t = item.transform
      const area = item.source_width * item.source_height
      total += area
      characters += Array.from(item.text?.value ?? '').length
      if (
        area > 36_000_000 ||
        total > 128_000_000 ||
        characters > 16384 ||
        x >= r ||
        y >= b ||
        r > width ||
        b > height
      )
        return false
      if ((item.mode === 'text') !== !!item.text) return false
      return (
        !!item.z_index ||
        (!item.text &&
          !x &&
          !y &&
          r === width &&
          b === height &&
          item.source_width === width &&
          item.source_height === height &&
          !t.dx &&
          !t.dy &&
          !t.rotate_deg &&
          t.scale_x === 1 &&
          t.scale_y === 1)
      )
    })
  })
const output = z.union([
  z.strictObject({ kind: z.literal('flat'), file_id: id }),
  z.strictObject({
    kind: z.literal('files'),
    file_ids: z.array(id).min(1).max(100),
    reason: z.enum([
      'missing_geometry',
      'invalid_geometry',
      'over_budget',
      'unsupported_format',
    ]),
  }),
  layerOutput,
])
const version = z
  .strictObject({
    schema_version: z.literal(1),
    artwork_id: id,
    version_id: id,
    parent_version_id: id.nullable(),
    created_at: stamp,
    operation,
    batch_id: id.nullable(),
    output_index: count.nullable(),
    inputs: z.array(input).max(16),
    mask_file_id: id.nullable(),
    output,
  })
  .refine(
    (item) =>
      item.operation !== 'compose' ||
      (item.parent_version_id !== null &&
        item.parent_version_id !== item.version_id &&
        item.inputs.length === 0 &&
        item.batch_id === null &&
        item.output_index === null &&
        item.mask_file_id === null &&
        item.output.kind === 'layers'),
  )
const summary = z.object({
  id,
  title: z.string(),
  revision: count.positive(),
  updated_at: stamp,
  primary_version_id: id.nullable(),
  cover_version_id: id.nullable(),
  cover_file_id: id.nullable(),
  thumbnail_file_id: id.nullable(),
  version_count: count,
})
const versionInfo = z.object({
  id,
  parent_version_id: id.nullable(),
  parent_removed: z.boolean(),
  number: count.positive(),
  operation,
  output_index: count.nullable(),
  batch_id: id.nullable(),
  kind: z.enum(['flat', 'layers', 'files']),
  created_at: stamp,
  child_count: count,
  width: dimension.nullish().catch(undefined),
  height: dimension.nullish().catch(undefined),
  favorite: z.boolean(),
  thumbnail_file_id: id.nullable(),
  file_id: id.nullable(),
})
const page = <T extends z.ZodType>(item: T) =>
  z.object({
    items: z.array(item),
    next_cursor: cursor,
    refresh_available: z.boolean().default(false),
  })
const versions = page(versionInfo)
const detail = summary.extend({ versions })
const impact = z.object({
  revision: count.positive(),
  versions: count,
  affects_primary: z.boolean(),
  templates: count.optional(),
  project_assets: count.optional(),
  pending_tasks: count,
  related_artworks: count,
  chats: count,
  videos: count,
  children: count,
})
const render = z
  .object({
    id,
    purpose: z.enum(['thumbnail', 'export', 'video_frame']),
    state: z.enum(['queued', 'running', 'failed', 'ready']),
    file_id: id.nullable(),
    width: dimension.nullable(),
    height: dimension.nullable(),
    error_code: z.string().nullable(),
  })
  .refine(
    (item) =>
      item.state !== 'ready' || !!(item.file_id && item.width && item.height),
  )
const target = z.object({ artwork_id: id, version_id: id })

export type ArtworkSupport = z.infer<typeof caps>
export type ArtworkSummary = z.infer<typeof summary>
export type ArtworkDetail = z.infer<typeof detail>
export type VersionInfo = z.infer<typeof versionInfo>
export type ArtworkVersion = z.infer<typeof version>
export type VersionTarget = z.infer<typeof target>
export type VersionSource = VersionTarget & { file_id: string }
export type RenderJob = z.infer<typeof render>
export type LayerOutput = z.infer<typeof layerOutput>
export type RasterLayer = z.infer<typeof layer>
export type LayerText = z.infer<typeof layerCaption>
export type ArtworkContext = Pick<
  ArtworkVersion,
  'schema_version' | 'parent_version_id' | 'inputs'
> & {
  artwork_id: string | null
  operation: 'generate' | 'edit' | 'mask' | 'split'
}
export type ArtworkFilter = {
  text?: string
  source?: 'studio' | 'chat'
  model_id?: string
  favorite?: boolean
  from?: string
  until?: string
}
export type ArtworkPatch = {
  title?: string
  primary_version_id?: string | null
}

const root = '/v1/image-artworks'
const config = { baseURL: API_BASE_URL + '/api' }
function invalid(): never {
  throw new APIError(502, 'INVALID_ARTWORK', 'Invalid artwork response')
}
function checked<T extends z.ZodType>(schema: T, raw: unknown): z.output<T> {
  const data = schema.safeParse(raw)
  if (!data.success) return invalid()
  return data.data
}
function path(work: string, vid?: string) {
  if (
    !id.safeParse(work).success ||
    (vid !== undefined && !id.safeParse(vid).success)
  )
    return invalid()
  return root + '/' + work + (vid ? '/versions/' + vid : '')
}
function conditional(revision: number) {
  return { 'If-Match': '"artwork-' + revision + '"' }
}
function workDetail(raw: unknown, work: string) {
  const data = checked(detail, raw)
  if (data.id !== work) return invalid()
  return data
}

export const imageArtworks = {
  async capabilities(signal?: AbortSignal) {
    const data = checked(
      caps,
      await apiClient.get<unknown>(root + '/capabilities', {
        ...config,
        signal,
      }),
    )
    return data.enabled && data.schema_versions.includes(1) ? data : null
  },
  async search(filter: ArtworkFilter, next?: string, signal?: AbortSignal) {
    const data = checked(
      page(summary),
      await apiClient.post<unknown>(
        root + '/search',
        { ...filter, cursor: next },
        { ...config, signal },
      ),
    )
    if (next && data.next_cursor === next) return invalid()
    return data
  },
  async detail(work: string, signal?: AbortSignal) {
    return workDetail(
      await apiClient.get<unknown>(path(work), { ...config, signal }),
      work,
    )
  },
  async versions(
    work: string,
    parent?: string,
    next?: string,
    signal?: AbortSignal,
  ) {
    const params = {
      ...(parent ? { parent_version_id: parent } : {}),
      ...(next ? { cursor: next } : {}),
    }
    const data = checked(
      versions,
      await apiClient.get<unknown>(path(work) + '/versions', {
        ...config,
        signal,
        params,
      }),
    )
    if (
      (next && data.next_cursor === next) ||
      (parent && data.items.some((v) => v.parent_version_id !== parent))
    )
      return invalid()
    return data
  },
  async version(work: string, vid: string, signal?: AbortSignal) {
    const data = checked(
      version,
      await apiClient.get<unknown>(path(work, vid), { ...config, signal }),
    )
    if (data.artwork_id !== work || data.version_id !== vid) return invalid()
    return data
  },
  async importBatch(
    batch_id: string,
    output_index: number,
    request_id: string,
  ) {
    return checked(
      target,
      await apiClient.post<unknown>(
        root + '/import',
        { request_id, batch_id, output_index },
        config,
      ),
    )
  },
  async compose(
    work: string,
    parent_version_id: string,
    output: LayerOutput,
    request_id: string,
  ) {
    const body = {
      request_id,
      parent_version_id,
      operation: 'compose',
      output: checked(layerOutput, output),
    }
    const data = checked(
      version,
      await apiClient.post<unknown>(path(work) + '/versions', body, {
        ...config,
        timeout: 65000,
      }),
    )
    if (
      data.artwork_id !== work ||
      data.parent_version_id !== parent_version_id ||
      data.operation !== 'compose' ||
      data.output.kind !== 'layers' ||
      data.batch_id !== null
    )
      return invalid()
    return data
  },
  async patch(
    work: string,
    revision: number,
    changes: ArtworkPatch,
    request_id: string,
  ) {
    return workDetail(
      await apiClient.patch<unknown>(
        path(work),
        { request_id, ...changes },
        { ...config, headers: conditional(revision) },
      ),
      work,
    )
  },
  async favorite(work: string, vid: string, favorite: boolean) {
    return checked(
      z.object({ favorite: z.literal(favorite), revision: count.positive() }),
      await apiClient.put<unknown>(
        path(work, vid) + '/favorite',
        { favorite },
        config,
      ),
    )
  },
  async textSuggestion(
    work: string,
    vid: string,
    layerId: string,
    signal?: AbortSignal,
  ) {
    if (!id.safeParse(layerId).success) return invalid()
    const response = await apiClient.get<unknown>(
      path(work, vid) + '/layers/' + layerId + '/text-suggestion',
      { ...config, signal, cache: 'no-store', redirect: 'error' },
    )
    return checked(
      z.strictObject({ text: layerCaption.shape.value.nullable() }),
      response,
    ).text
  },
  async preview(
    work: string,
    vid: string,
    layerId: string,
    text?: LayerText,
    signal?: AbortSignal,
  ) {
    if (!id.safeParse(layerId).success) return invalid()
    return apiClient.post<Blob>(
      path(work, vid) + '/layers/' + layerId + '/preview',
      { text },
      {
        ...config,
        signal,
        cache: 'no-store',
        redirect: 'error',
        readResponse: async (response) => {
          if (!response.ok) {
            const problem = await response.json().catch(() => null)
            throw new APIError(
              response.status,
              'LAYER_PREVIEW',
              typeof problem?.detail === 'string'
                ? problem.detail
                : 'preview_failed',
            )
          }
          if (response.headers.get('Content-Type') !== 'image/png')
            return invalid()
          const blob = await response.blob()
          if (!blob.size || blob.size > 10 * 1024 * 1024) return invalid()
          return blob
        },
      },
    )
  },
  async render(
    work: string,
    vid: string,
    purpose: RenderJob['purpose'],
    request_id: string,
  ) {
    const data = checked(
      render,
      await apiClient.post<unknown>(
        path(work, vid) + '/renders',
        { request_id, purpose, format: 'png' },
        config,
      ),
    )
    if (data.purpose !== purpose) return invalid()
    return data
  },
  async poll(work: string, job: string, signal?: AbortSignal) {
    if (!id.safeParse(job).success) return invalid()
    const data = checked(
      render,
      await apiClient.get<unknown>(path(work) + '/renders/' + job, {
        ...config,
        signal,
      }),
    )
    if (data.id !== job) return invalid()
    return data
  },
  async impact(work: string, vid?: string, signal?: AbortSignal) {
    return checked(
      impact,
      await apiClient.get<unknown>(path(work) + '/deletion-impact', {
        ...config,
        signal,
        params: vid ? { version_id: vid } : {},
      }),
    )
  },
  async remove(
    work: string,
    vid: string | undefined,
    revision: number,
    key: string,
  ) {
    return checked(
      z.object({ removed: z.literal(true), retained_file_count: count }),
      await apiClient.delete<unknown>(path(work, vid), {
        ...config,
        headers: { ...conditional(revision), 'Idempotency-Key': key },
      }),
    )
  },
}
