import { z } from 'zod'
import type { EditorPackage, Scenes } from '@/api/creative-exchange'
import {
  motionSchema,
  performanceSchema,
  type MotionWindow,
  type Channel,
  type MotionScope,
  type Dolly,
  type PerformanceTake,
} from '@/api/creative-performance'
import { apiClient, APIError } from '@/api/client'
import {
  projectPath,
  studioBlob,
  studioConfig,
  studioMediaReader,
  studioPart,
  studioValue,
  studioWrite,
} from '@/api/creative'
import { assetSchema, studioId as id } from '@/api/creative-document'
import { bakeSchema, directiveSchema, type Bake } from '@/api/creative-stage'
import { matchesChecksum } from '@/api/creative-checksum'
import { groupSchema, isAnswered, type Takes } from '@/api/creative-takes'
import type { MethodUse } from '@/api/skill-use-contract'

const previewImage = studioMediaReader(
  ['image/png'],
  4 * 1024 ** 2,
  'title_proof_failed',
)
const previewIssue = z.object({
  detail: z.enum([
    'font_unavailable',
    'title_too_long',
    'invalid_studio_request',
  ]),
})
async function readTitleProof(response: Response, signal: AbortSignal) {
  if (response.ok) return previewImage(response, signal)
  const length = Number(response.headers.get('content-length'))
  if (
    response.status === 422 &&
    length > 0 &&
    length <= 4096 &&
    response.headers.get('content-type')?.split(';')[0].trim() ===
      'application/json'
  ) {
    const issue = previewIssue.safeParse(
      await response.json().catch(() => null),
    )
    signal.throwIfAborted()
    if (issue.success) {
      const code = issue.data.detail
      throw new APIError(
        422,
        'INVALID_STUDIO_TITLE',
        code === 'font_unavailable' ? 'title_glyph_missing' : code,
      )
    }
  }
  throw new APIError(
    response.status,
    'STUDIO_TITLE_PREVIEW',
    'title_proof_failed',
  )
}

const planners = z.object({
  items: z.array(
    z.object({
      id,
      name: z.string(),
      provider: z.string(),
      instance: z.string(),
    }),
  ),
  max_output: z.number().int().positive(),
})
const shot = z.object({
  title: z.string().min(1).max(120),
  scene: z.string().max(64),
  note: z.string().max(1000),
  asset_id: id.nullable(),
  frames: z.number().int().min(1).max(43200),
})
const scenes = z
  .strictObject({
    stage: z.enum([
      'queued',
      'running',
      'interrupted',
      'cancelled',
      'failed',
      'extract',
      'compose',
      'restore',
      'verify',
      'assemble',
      'reopen',
      'publish',
      'complete',
    ]),
    done: z.number().int().min(0).max(8),
    total: z.number().int().min(1).max(8),
    frames: z.number().int().min(1).max(1152),
    titled: z.boolean(),
    movie_sha256: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
    width: z.number().int().positive().optional(),
    height: z.number().int().positive().optional(),
  })
  .refine((v) => v.done <= v.total)
const binding = z
  .strictObject({
    clip: id,
    bones: z.number().int().min(1).max(1024),
    parts: z.number().int().positive(),
    vertices: z.number().int().positive(),
    scanned: z.number().int().positive(),
    max_influences: z.number().int().min(1).max(4),
    weight_error: z.number().min(0).lt(1e-4),
    source_frames: z.number().int().min(1).max(144),
    picture: z.enum(['copy', 'title', 'conform']).optional(),
  })
  .refine((v) => v.scanned <= v.vertices && v.max_influences <= v.bones)
const receipt = z
  .object({
    id,
    attempt: z
      .string()
      .regex(/^[0-9a-f]{64}$/)
      .optional(),
    revision_id: id,
    kind: z.enum(['plan', 'review', 'package']),
    exchange: z.boolean().optional(),
    state: z.enum([
      'queued',
      'running',
      'complete',
      'failed',
      'interrupted',
      'cancelled',
    ]),
    error: z.string().nullable(),
    created_at: z.string(),
    model: z.string().nullable(),
    motion: motionSchema.optional(),
    group: groupSchema.optional(),
    motion_phase: z.enum(['waiting', 'sampling', 'retarget']).optional(),
    directive: directiveSchema.optional(),
    bake: bakeSchema.optional(),
    scenes: scenes.optional(),
    scene_checks: z.array(binding).min(1).max(8).optional(),
    scene_title: z
      .strictObject({
        name: z.string().min(1).max(16),
        caption: z.string().min(1).max(40),
      })
      .nullish(),
    source: performanceSchema.optional(),
    items: z.array(shot).max(8),
    clip_id: id.nullable(),
    bytes: z.number().positive().nullable(),
    sha256: z
      .string()
      .regex(/^[0-9a-f]{64}$/)
      .nullable(),
    tokens: z.number().nonnegative().nullable(),
    cost_usd: z.number().nonnegative().nullable(),
    price_source: z.string().nullable(),
  })
  .refine(({ scene_checks: checks, scenes, state }) => {
    if (!checks) return true
    if (
      state !== 'complete' ||
      scenes?.total !== checks.length ||
      new Set(checks.map((v) => v.clip)).size !== checks.length
    )
      return false
    if (checks[0].picture === undefined)
      return checks.every((c) => c.picture === undefined)
    if (checks[0].picture === 'conform')
      return checks.every((c) => c.picture === 'conform')
    return checks.every(
      (v, i) =>
        v.picture ===
        (scenes.titled && i === checks.length - 1 ? 'title' : 'copy'),
    )
  })
  .refine(
    (r) =>
      r.scene_title === undefined ||
      (!!r.scenes && r.scenes.titled === !!r.scene_title),
  )
  .refine(
    (r) =>
      !r.scenes ||
      (r.kind === 'package' &&
        !r.exchange &&
        !r.bake &&
        !r.clip_id &&
        (r.state !== 'complete' ||
          (r.scenes.stage === 'complete' &&
            r.scenes.done === r.scenes.total &&
            !!r.scenes.movie_sha256 &&
            !!r.scenes.width &&
            !!r.scenes.height))),
  )
  .refine(
    (r) =>
      !r.motion_phase ||
      (r.motion?.intent === 'locomotion' &&
        ['running', 'queued', 'interrupted'].includes(r.state)),
  )
  .refine(
    ({ group, motion, id }) =>
      !group ||
      (!!motion &&
        (motion.intent === 'sequence' || motion.intent === 'locomotion') &&
        (group.id === id) === (group.key === 'A') &&
        (!group.choice || group.key === 'A')),
  )
  .refine(
    ({ group, state }) => state !== 'complete' || !group || isAnswered(group),
  )
  .refine((r) =>
    r.motion
      ? r.kind === 'plan' &&
        !!r.clip_id &&
        !r.items.length &&
        (r.state === 'complete') === !!r.motion.patch
      : r.state !== 'complete' ||
        (r.kind === 'plan' ? r.items.length > 0 : !!r.bytes && !!r.sha256),
  )
const receipts = z.object({ items: z.array(receipt) })
export type Receipt = z.infer<typeof receipt>
export type Card = z.infer<typeof shot>
export type Plan = {
  revision_id: string
  model_id: string
  goal: string
  language: 'zh' | 'en'
  assets: string[]
  clip_id: string | null
  motion?: {
    scope: MotionScope
    intent?: import('@/api/creative-contacts').MotionIntent
    cue?: import('@/api/creative-stage').ActingCue
    dolly?: Dolly
    source: PerformanceTake
    window?: MotionWindow
    channels?: Channel[]
  }
  asset?: string
  blender?: MethodUse['pin']
  alternatives?: MethodUse['pin'][]
  confirm_one_call: true
}
const jobPath = (pid: string, jid: string) =>
  projectPath(pid) + '/jobs/' + studioPart(jid)
export const pending = (job: Receipt) =>
  job.state === 'running' || job.state === 'queued'
function lead(pair: Receipt[]) {
  const [first, second, ...rest] = pair
  if (
    first?.group?.key !== 'A' ||
    second?.group?.key !== 'B' ||
    second.group.id !== first.id ||
    rest.length
  )
    throw new Error('invalid_document')
  return first
}
export const jobs = {
  async planners(signal?: AbortSignal) {
    return studioValue(
      planners,
      await apiClient.get<unknown>('/v1/creative/planners', {
        ...studioConfig,
        signal,
      }),
    )
  },
  async titlePreview(
    pid: string,
    revision: string,
    body: NonNullable<Scenes['title']>,
    signal?: AbortSignal,
  ) {
    return apiClient.post<Blob>(
      projectPath(pid) +
        '/revisions/' +
        studioPart(revision) +
        '/title-preview',
      body,
      {
        ...studioConfig,
        signal,
        readResponse: readTitleProof,
      },
    )
  },
  async list(pid: string, bid: string, signal?: AbortSignal) {
    return studioValue(
      receipts,
      await apiClient.get<unknown>(
        projectPath(pid) + '/jobs?branch_id=' + studioPart(bid),
        { ...studioConfig, signal },
      ),
    ).items
  },
  async get(pid: string, jid: string, signal?: AbortSignal) {
    const result = studioValue(
      receipt,
      await apiClient.get<unknown>(jobPath(pid, jid), {
        ...studioConfig,
        signal,
      }),
    )
    if (result.id !== jid) throw new Error('invalid_document')
    return result
  },
  async bake(pid: string, body: Bake, key: string) {
    return studioValue(
      receipt,
      await apiClient.post<unknown>(
        projectPath(pid) + '/performances',
        body,
        studioWrite(key),
      ),
    )
  },
  async movie(pid: string, job: Receipt, signal?: AbortSignal) {
    const digest = job.bake?.movie_sha256 ?? job.scenes?.movie_sha256
    if (job.state !== 'complete' || !digest) throw new Error('delivery_missing')
    const blob = await studioBlob(
      jobPath(pid, job.id) + '/movie',
      ['video/mp4'],
      (job.scenes ? 512 : 256) * 1024 ** 2,
      signal,
    )
    if (!(await matchesChecksum(blob, digest))) throw new Error('media_offline')
    return blob
  },
  async keep(pid: string, job: Receipt, title: string) {
    const sha256 = job.bake?.movie_sha256
    if (job.state !== 'complete' || !sha256) throw new Error('delivery_missing')
    const item = studioValue(
      assetSchema,
      await apiClient.post<unknown>(
        jobPath(pid, job.id) + '/keep',
        { title, sha256 },
        { ...studioConfig, timeout: 90000 },
      ),
    )
    if (
      item.origin.kind !== 'performance' ||
      item.origin.source_id !== job.id ||
      item.origin.motion !== job.bake?.source ||
      item.origin.clip_id !== job.clip_id ||
      item.kind !== 'video' ||
      item.properties.frames !== job.bake?.frames
    )
      throw new Error('performance_changed')
    return item
  },
  async request(
    pid: string,
    kind: 'plan' | 'review' | 'package',
    body: Plan | EditorPackage,
    key: string,
  ) {
    const planning = kind === 'plan'
    return studioValue(
      receipt,
      await apiClient.post<unknown>(
        projectPath(pid) + (planning ? '/plans' : '/exports'),
        planning
          ? body
          : {
              kind,
              revision_id: body.revision_id,
              ...(kind === 'package' && 'scenes' in body && body.scenes
                ? { scenes: body.scenes }
                : {}),
              ...(kind === 'package' && 'exchange' in body && body.exchange
                ? { exchange: body.exchange }
                : {}),
            },
        studioWrite(key),
      ),
    )
  },
  async change(pid: string, job: Receipt, action: 'resume' | 'cancel') {
    if (
      action === 'resume' &&
      (job.state !== 'interrupted' ||
        (job.kind === 'plan' &&
          !(
            ((job.group && isAnswered(job.group)) ||
              (job.motion_phase && job.motion?.intent === 'locomotion')) &&
            job.motion?.scope === 'action' &&
            job.motion.patch === null &&
            job.clip_id
          )))
    )
      throw new Error('paid_retry_forbidden')
    return studioValue(
      receipt,
      await apiClient.post<unknown>(
        jobPath(pid, job.id) + '/' + action,
        {},
        studioConfig,
      ),
    )
  },
  // Both answer with the pair. The first receipt is the one that carries the choice.
  async takes(pid: string, body: Takes, key: string) {
    return lead(
      studioValue(
        receipts,
        await apiClient.post<unknown>(
          projectPath(pid) + '/takes',
          body,
          studioWrite(key),
        ),
      ).items,
    )
  },
  async choose(pid: string, job: Receipt, previous: string | null) {
    if (!job.group || job.state !== 'complete' || !job.directive)
      throw new Error('performance_changed')
    return lead(
      studioValue(
        receipts,
        await apiClient.post<unknown>(
          projectPath(pid) + '/takes/' + studioPart(job.group.id) + '/choice',
          { job_id: job.id, approval: job.directive.approval, previous },
          studioConfig,
        ),
      ).items,
    )
  },
  async content(pid: string, job: Receipt, signal?: AbortSignal) {
    if (!job.bytes || job.state !== 'complete' || job.kind === 'plan')
      throw new Error('delivery_missing')
    const blob = await studioBlob(
      jobPath(pid, job.id) + '/content',
      [job.kind === 'review' ? 'video/mp4' : 'application/zip'],
      512 * 1024 ** 2,
      signal,
    )
    if (
      blob.size !== job.bytes ||
      (job.scenes &&
        (!job.sha256 || !(await matchesChecksum(blob, job.sha256))))
    )
      throw new Error('media_offline')
    return blob
  },
}
