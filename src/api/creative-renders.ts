import { z } from 'zod'
import isEqual from 'lodash/isEqual'
import { APIError, apiClient } from '@/api/client'
import { pin } from '@/api/skill-use-contract'
import {
  studioId as id,
  studioTile,
  assetSchema,
} from '@/api/creative-document'
import {
  editHeaders,
  projectPath,
  studioBlob,
  studioConfig,
  studioPart,
  studioValue,
} from '@/api/creative'
import { matchesChecksum } from '@/api/creative-checksum'

const limit = 8 * 1024 * 1024
const hash = z.string().regex(/^[a-f0-9]{64}$/)
const tool = z.string().regex(/^[A-Za-z0-9_.+~-]{1,64}$/)
const environment = z.strictObject({
  protocol: z.literal('studio-render/1'),
  image: z.string().regex(/^sha256:[0-9a-f]{64}$/),
  tools: z.strictObject({
    python: tool,
    pillow: tool,
    node: tool,
    remotion: tool,
    react: tool,
    three: tool,
    chromium: tool,
    ffmpeg: tool,
    lock: hash,
  }),
})
const profile = z.enum(['python', 'remotion'])
const target = pin.refine((p) => p.provider === 'assets')
const output = z.discriminatedUnion('mime', [
  z.strictObject({
    mime: z.literal('image/png'),
    width: z.literal(1280),
    height: z.literal(720),
    frames: z.literal(1),
    fps: z.literal(0),
  }),
  z.strictObject({
    mime: z.literal('video/mp4'),
    width: z.literal(960),
    height: z.literal(540),
    frames: z.literal(72),
    fps: z.literal(24),
  }),
])
const palette = z.enum(['brass', 'jade'])
const choice = z.strictObject({ pin: target, layer_id: id, palette })
const scope = choice.extend({
  application: z.literal('studio'),
  revision_id: id,
  profile,
  input_digest: hash,
  environment: hash,
})
const expires = z.number().int().positive()
const input = z.strictObject({
  format: z.enum(['wide', 'square', 'tall']),
  palette,
  focus: z.number().int().min(0).max(47),
  layers: z.array(studioTile).min(1).max(48),
})
const matches = (p: z.infer<typeof profile>, v: z.infer<typeof output>) =>
  (p === 'python') === (v.mime === 'image/png')
export const renderPreview = z
  .strictObject({
    id,
    dispatches: z.literal(0),
    case: scope,
    input,
    environment,
    expires,
    output,
    proof: hash,
    seconds: z.literal(150),
    retention: z.literal(3600),
  })
  .refine(
    (p) =>
      p.input.focus < p.input.layers.length &&
      p.input.palette === p.case.palette &&
      matches(p.case.profile, p.output) &&
      (p.case.profile === 'python' || p.input.layers.length === 1),
  )

const entry = z
  .strictObject({
    pin: target,
    profile,
    name: z.string().min(1).max(64),
    space: z.string().min(1).max(256),
    output,
  })
  .refine((s) => matches(s.profile, s.output))

const availability = z.union([
  z.strictObject({ state: z.enum(['off', 'offline', 'unavailable']) }),
  z.strictObject({ state: z.literal('available'), tool: entry }),
])

const events = {
  'run.accepted': 'accepted',
  'run.queued': 'queued',
  'run.started': 'running',
  'artifact.checking': 'running',
  'run.completed': 'completed',
  'run.cancel_requested': 'cancel_requested',
  'run.cancelled': 'cancelled',
  'run.failed': 'failed',
  'run.interrupted': 'interrupted',
} as const
const event = z.strictObject({
  type: z.enum(Object.keys(events) as (keyof typeof events)[]),
  seq: z.number().int().positive(),
  at: z.iso.datetime({ offset: true }),
})
const status = z.enum([
  'queued',
  'running',
  'cancel_requested',
  'cancelled',
  'completed',
  'interrupted',
  'failed',
])
const receipt = z
  .strictObject({
    id,
    case: scope,
    output,
    expires,
    status,
    failure: z
      .enum(['invalid_output', 'failed', 'timeout', 'interrupted'])
      .nullable(),
    artifact: z
      .strictObject({
        sha256: hash,
        size: z.number().int().positive().max(limit),
      })
      .nullable(),
    asset_id: id.nullable(),
    events: z.array(event).min(2).max(8),
  })
  .refine((r) => {
    const done = r.status === 'completed'
    const steps = r.events.map((e) => e.type)
    return (
      matches(r.case.profile, r.output) &&
      !!r.artifact === done &&
      (!r.asset_id || done) &&
      (r.status === 'failed' || r.status === 'interrupted') === !!r.failure &&
      r.events.every((e, i) => e.seq === i + 1) &&
      steps[0] === 'run.accepted' &&
      steps[1] === 'run.queued' &&
      events[steps[steps.length - 1]] === r.status &&
      (!done ||
        steps.join('/') ===
          'run.accepted/run.queued/run.started/artifact.checking/run.completed')
    )
  })
export const renderCatalog = z
  .discriminatedUnion('online', [
    z.strictObject({
      online: z.literal(false),
      choices: z.tuple([]),
      jobs: z.tuple([]),
    }),
    z.strictObject({
      online: z.literal(true),
      choices: z.array(entry).max(64),
      jobs: z.array(receipt).max(12),
      environment,
    }),
  ])
  .refine(
    (data) =>
      !data.online ||
      (new Set(data.jobs.map((r) => r.id)).size === data.jobs.length &&
        data.jobs.every((job) =>
          data.choices.some(
            (s) =>
              s.profile === job.case.profile && isEqual(s.pin, job.case.pin),
          ),
        )),
  )
export type RenderPlan = z.infer<typeof renderPreview>
export type RenderSpec = RenderPlan['input']
export type RenderChoice = z.infer<typeof choice>
export type RenderJob = z.infer<typeof receipt>
export type RenderTool = z.infer<typeof entry>
export type RenderCatalog = Extract<
  z.infer<typeof renderCatalog>,
  { online: true }
>
export type RenderPath = { pid: string; bid: string }
export type RenderDraft = RenderPath & {
  revision: string
  key: string
  choice: RenderChoice
}
export const working = (job: RenderJob) =>
  job.status === 'running' ||
  job.status === 'queued' ||
  job.status === 'cancel_requested'

const root = ({ pid, bid }: RenderPath) =>
  projectPath(pid) + '/branches/' + studioPart(bid) + '/skill-renders'
const path = (s: RenderPath, rid: string) => root(s) + '/' + studioPart(rid)
function verify(ok: boolean) {
  if (!ok)
    throw new APIError(
      502,
      'INVALID_RENDER_RESPONSE',
      'render_approval_changed',
    )
}
function bound(draft: RenderDraft, p: RenderPlan) {
  const c = p.case
  verify(
    c.revision_id === draft.revision &&
      c.layer_id === draft.choice.layer_id &&
      c.palette === draft.choice.palette &&
      isEqual(c.pin, draft.choice.pin),
  )
}
function job(raw: unknown, rid: string) {
  const item = studioValue(receipt, raw)
  verify(item.id === rid)
  return item
}
export const renders = {
  async availability(requested: RenderTool['pin'], signal?: AbortSignal) {
    const boundPin = studioValue(target, requested)
    const result = studioValue(
      availability,
      await apiClient.post<unknown>(
        '/v1/creative/skill-renders/availability',
        boundPin,
        { ...studioConfig, signal },
      ),
    )
    if (result.state === 'available') verify(isEqual(result.tool.pin, boundPin))
    return result
  },
  async catalog(s: RenderPath, signal?: AbortSignal) {
    return studioValue(
      renderCatalog,
      await apiClient.get<unknown>(root(s), { ...studioConfig, signal }),
    )
  },
  async preview(draft: RenderDraft, signal?: AbortSignal) {
    const reply = await apiClient.post<unknown>(
      root(draft) + '/preview',
      studioValue(choice, draft.choice),
      { ...editHeaders(draft.revision, draft.key), signal },
    )
    const p = studioValue(renderPreview, reply)
    bound(draft, p)
    return p
  },
  async start(draft: RenderDraft, plan: RenderPlan) {
    const p = studioValue(renderPreview, plan)
    bound(draft, p)
    const raw = await apiClient.post<unknown>(
      root(draft),
      {
        ...studioValue(choice, draft.choice),
        approve: true,
        proof: p.proof,
        expires: p.expires,
      },
      editHeaders(draft.revision, draft.key),
    )
    const result = job(raw, p.id)
    verify(isEqual(result.case, p.case))
    return result
  },
  async read(s: RenderPath, rid: string, signal?: AbortSignal) {
    return job(
      await apiClient.get<unknown>(path(s, rid), { ...studioConfig, signal }),
      rid,
    )
  },
  async cancel(s: RenderPath, rid: string) {
    return job(
      await apiClient.post<unknown>(path(s, rid) + '/cancel', {}, studioConfig),
      rid,
    )
  },
  async content(s: RenderPath, item: RenderJob, signal?: AbortSignal) {
    const r = studioValue(receipt, item)
    if (!r.artifact)
      throw new APIError(409, 'UNVERIFIED_RENDER', 'render_not_found')
    const blob = await studioBlob(
      path(s, r.id) + '/content',
      [r.output.mime],
      r.artifact.size,
      signal,
    )
    verify(
      blob.size === r.artifact.size &&
        (await matchesChecksum(blob, r.artifact.sha256)),
    )
    return blob
  },
  async keep(s: RenderPath, item: RenderJob, title: string) {
    const r = studioValue(receipt, item)
    if (!r.artifact)
      throw new APIError(409, 'UNVERIFIED_RENDER', 'render_not_found')
    const body = {
      title: studioValue(z.string().trim().min(1).max(120), title),
      sha256: r.artifact.sha256,
    }
    const raw = await apiClient.post<unknown>(
      path(s, r.id) + '/keep',
      body,
      editHeaders(r.case.revision_id),
    )
    const a = studioValue(assetSchema, raw)
    verify(
      a.origin.kind === 'render' &&
        a.origin.source_id === r.id &&
        a.origin.revision_id === r.case.revision_id &&
        a.digest === body.sha256 &&
        a.size === r.artifact.size &&
        a.kind === (r.case.profile === 'python' ? 'image' : 'video') &&
        a.properties.frames === (a.kind === 'image' ? 0 : 72),
    )
    return a
  },
}
