import { z } from 'zod'
import { apiClient } from '@/api/client'
import {
  editHeaders,
  projectPath,
  studioBlob,
  studioConfig,
  studioPart,
  studioValue,
} from '@/api/creative'
import { assetSchema, studioId as id } from '@/api/creative-document'

const count = z.number().int().nonnegative()
const proof = z.string().regex(/^[a-f0-9]{64}$/)
const mode = z.enum(['preview', 'script', 'voice'])
// What a line can be read in now. OpenAI recommends the first two.
const voices = z.enum([
  'marin',
  'cedar',
  'alloy',
  'ash',
  'ballad',
  'coral',
  'echo',
  'sage',
  'shimmer',
  'verse',
])
export const voiceNames = voices.options
// A saved run keeps the voice it was made in, also one that is gone.
const savedVoice = z.string().min(1).max(64).nullable()
const field = z.enum(['notes', 'roles', 'dialogue'])
export const TARGET_LIMIT = 32
const selection = z.strictObject({
  revision_id: id,
  mode,
  model_id: id.nullable(),
  targets: z.array(id).min(1).max(TARGET_LIMIT),
  fields: z.array(field).max(3),
  voice: voices.nullable(),
  language: z.enum(['zh', 'en']),
})
const savedSelection = selection.extend({ voice: savedVoice })
const suggestion = z.object({
  clip_id: id,
  cue_id: id.nullable(),
  text: z.string().max(120),
})
const advice = z.object({
  summary: z.string().max(320),
  attention: z.array(z.string().max(160)).max(4),
  suggestions: z.array(suggestion).max(8),
})
const unit = z.object({
  target_id: id,
  clip_id: id,
  scene_id: id.nullable(),
  samples: count,
  characters: count.optional(),
  shots: count.optional(),
  estimate_micros: count.nullable(),
  cached: z.boolean(),
  previous_unknown: z.boolean().optional(),
  alternative: z
    .object({ asset_id: id, version: z.number().int().positive() })
    .optional(),
  state: z.enum(['pending', 'active', 'ready', 'failed', 'uncertain']),
  error: z.string().nullish(),
  bytes: count.optional(),
  frames: count.optional(),
  asset_id: id.optional(),
  tokens: count.nullish(),
  cost_usd: z.number().nonnegative().nullish(),
  price_source: z.string().nullish(),
  notes: advice.optional(),
})
const plan = z.object({
  proof,
  model: z.string().nullable(),
  steps: z.array(unit).min(1).max(TARGET_LIMIT),
})
const quote = plan.extend({ dispatches: z.literal(0) })
export const sceneRunSchema = plan.extend({
  id,
  selection: savedSelection,
  revision_id: id,
  state: z.enum([
    'queued',
    'running',
    'pausing',
    'stopping',
    'paused',
    'complete',
    'partial',
    'stopped',
  ]),
  epoch: count,
  error: z.string().nullish(),
  until: count,
  created_at: z.string(),
  updated_at: z.string(),
})
const models = z.object({
  items: z.array(
    z.object({
      id,
      name: z.string(),
      instance: z.string(),
      provider: z.string(),
      modes: z.array(mode),
    }),
  ),
})
const recent = z.object({
  items: z.array(sceneRunSchema),
  assets: z.array(assetSchema),
})
const summary = sceneRunSchema
  .pick({
    id: true,
    revision_id: true,
    state: true,
    created_at: true,
    model: true,
  })
  .extend({
    number: count,
    ready: count,
    total: count,
    uncertain: count,
    mode,
    voice: savedVoice,
  })
const archive = z.object({ items: z.array(summary), next: id.nullable() })
export type RunSummary = z.infer<typeof summary>
export type HistoryFilter = {
  mode?: RunMode
  revision?: string
  attention?: boolean
  before?: string
}
export type RunMode = z.infer<typeof mode>
export type Field = z.infer<typeof field>
export type Suggestion = z.infer<typeof suggestion>
export type SceneRun = z.infer<typeof sceneRunSchema>
export type RunPlan = z.infer<typeof plan>
export type Unit = z.infer<typeof unit>
export type Selection = z.infer<typeof selection>
export type Command = 'pause' | 'resume' | 'stop'
export type Offer = { selection: Selection; key: string; plan: RunPlan }
export function isActive(run: SceneRun) {
  return ['queued', 'running', 'pausing', 'stopping'].includes(run.state)
}
export function firstPending(plan: RunPlan) {
  const i = plan.steps.findIndex((s) => s.state === 'pending')
  return i < 0 ? plan.steps.length : i
}
const path = (pid: string) => projectPath(pid) + '/scene-runs'

function approval(plan: RunPlan, count: number, repeat: boolean) {
  return {
    count,
    calls: plan.model ? count : 0,
    proof: plan.proof,
    ...(repeat ? { acknowledge_previous: true } : {}),
  }
}

export const sceneRuns = {
  async models(signal?: AbortSignal) {
    return studioValue(
      models,
      await apiClient.get<unknown>('/v1/creative/scene-models', {
        ...studioConfig,
        signal,
      }),
    ).items
  },
  async recent(pid: string, branch: string, signal?: AbortSignal) {
    return studioValue(
      recent,
      await apiClient.get<unknown>(
        path(pid) + '?branch_id=' + studioPart(branch),
        { ...studioConfig, signal },
      ),
    )
  },
  async archived(
    pid: string,
    branch: string,
    run: string,
    signal?: AbortSignal,
  ) {
    const result = studioValue(
      recent,
      await apiClient.get<unknown>(
        path(pid) +
          '?branch_id=' +
          studioPart(branch) +
          '&run_id=' +
          studioPart(run),
        { ...studioConfig, signal },
      ),
    )
    return {
      run: studioValue(
        sceneRunSchema,
        result.items.find((r) => r.id === run),
      ),
      assets: result.assets,
    }
  },
  async history(
    pid: string,
    branch: string,
    filters: HistoryFilter,
    signal?: AbortSignal,
  ) {
    const params = new URLSearchParams({ branch_id: studioPart(branch) })
    if (filters.mode) params.set('mode', mode.parse(filters.mode))
    if (filters.revision)
      params.set('revision_id', studioPart(filters.revision))
    if (filters.attention) params.set('attention', 'true')
    if (filters.before) params.set('before', studioPart(filters.before))
    return studioValue(
      archive,
      await apiClient.get<unknown>(
        path(pid) + '/history?' + params.toString(),
        { ...studioConfig, signal },
      ),
    )
  },
  async quote(pid: string, spec: Selection, key: string): Promise<Offer> {
    const plan = studioValue(
      quote,
      await apiClient.post<unknown>(
        path(pid) + '/quote',
        selection.parse(spec),
        editHeaders(spec.revision_id, key),
      ),
    )
    return { selection: spec, key, plan }
  },
  async start(
    pid: string,
    { selection, key, plan }: Offer,
    count: number,
    repeat = false,
  ) {
    return studioValue(
      sceneRunSchema,
      await apiClient.post<unknown>(
        path(pid),
        { selection, ...approval(plan, count, repeat) },
        editHeaders(selection.revision_id, key),
      ),
    )
  },
  async control(
    pid: string,
    run: SceneRun,
    action: Command,
    key: string,
    count = 1,
    repeat = false,
  ) {
    return studioValue(
      sceneRunSchema,
      await apiClient.post<unknown>(
        path(pid) + '/' + studioPart(run.id) + '/control',
        {
          action,
          epoch: run.epoch,
          approval: action === 'resume' ? approval(run, count, repeat) : null,
        },
        editHeaders(run.revision_id, key),
      ),
    )
  },
  content(pid: string, runId: string, target: string, signal?: AbortSignal) {
    return studioBlob(
      path(pid) + '/' + studioPart(runId) + '/content/' + studioPart(target),
      ['video/mp4'],
      512 * 1024 * 1024,
      signal,
    )
  },
}
