import { z } from 'zod'
import {
  assetSchema,
  cutSchema,
  previewSchema,
  studioId as id,
} from '@/api/creative-document'
import {
  cameraPoint,
  skillControls,
  skillPackage,
  skillStamp,
} from '@/api/creative-recipes'
import {
  shootAdapter,
  shootReceipt,
  skillQuote,
  trialCost,
} from '@/api/creative-shoots'

const uint = z.number().int().nonnegative()
const proof = z.string().regex(/^[0-9a-f]{64}$/)
const at = z.string().datetime({ offset: true })
const unique = (values: string[]) => new Set(values).size === values.length
const ids = z.array(id).max(12).refine(unique)
const tool = z.union([
  id,
  z.enum(['push', 'drift', 'reveal', 'cover', 'relight', 'animate']),
])
const field = z.enum(['notes', 'lines', 'looks', 'frames'])
const scope = z
  .strictObject({
    revision_id: id,
    language: z.enum(['zh', 'en']),
    targets: ids,
    references: ids,
    fields: z.array(field).max(4).refine(unique),
    skills: z.array(id).max(6).refine(unique),
    image_id: id.nullable(),
    video_id: id.nullable(),
    previous_id: id.nullable(),
  })
  .refine(
    (v) => v.targets.length > 0 && unique([...v.targets, ...v.references]),
  )
const model = shootAdapter.omit({ routes: true })
export const directorModels = z.object({
  items: z.array(shootAdapter.extend({ vision: z.boolean() })),
})
export const projectBrief = z
  .strictObject({
    scope,
    model_id: id.nullable(),
    goal: z.string().max(1200),
  })
  .refine(({ scope: s, model_id, goal }) =>
    model_id
      ? !!goal.trim()
      : !goal &&
        !s.fields.length &&
        !s.image_id &&
        !s.video_id &&
        !s.previous_id,
  )
const usage = z.object({
  tokens: uint.nullable(),
  cost_usd: z.number().nonnegative().nullable(),
  price_source: z.string().nullable(),
})
const allowance = z.object({
  calls: uint.max(6),
  usd_micros: uint,
  cny_micros: uint,
  unpriced: uint.max(6),
})
const budget = allowance.extend({
  metered: z.boolean(),
  unknown: z.boolean(),
  previous: z.boolean(),
})
const offer = z.object({ proof, budget, expires: uint })
export const permission = allowance
  .extend({
    proof,
    accept_metered: z.boolean(),
    accept_unknown: z.boolean(),
    acknowledge_previous: z.boolean(),
  })
  .strict()
const decision = z.strictObject({
  target_id: id,
  source: tool,
  controls: skillControls,
  value: z.string().max(480),
})
const beat = decision.extend({
  source: tool.nullable(),
  reason: z.string().max(360),
})
const proposal = z.object({
  title: z.string().max(128),
  overview: z.string().max(640),
  attention: z.array(z.string().max(360)).max(4),
  beats: z.array(beat).min(1).max(12),
})
const option = skillStamp
  .extend({ targets: ids, recipe: skillPackage.shape.recipe.nullable() })
  .refine((s) =>
    s.recipe
      ? s.recipe.tool === s.tool
      : s.tool === 'look/1' || s.tool === 'animate/1',
  )
export const projectDraft = z
  .strictObject({ steps: z.array(decision).min(1).max(12) })
  .refine((d) => unique(d.steps.map((s) => s.target_id)))
const slot = z.strictObject({
  slot: uint,
  editable: z.boolean(),
  kind: z.enum(['clip', 'text', 'image']),
  name: z.string(),
  options: z.array(uint),
  start: uint.optional(),
  frames: uint.optional(),
  format: z.enum(['tall', 'wide', 'square']),
  note: z.string().optional(),
  group: z.string().optional(),
  scene: z.string().optional(),
  episode: z.string().optional(),
  scene_note: z.string().optional(),
  lines: z
    .array(z.strictObject({ speaker: z.string(), text: z.string() }))
    .optional(),
  continuity: z
    .array(
      z.strictObject({
        kind: z.string(),
        name: z.string(),
        note: z.string(),
        exception: z.string(),
      }),
    )
    .optional(),
  previous: z
    .strictObject({
      option: uint.nullable(),
      reason: z.string(),
      value: z.string(),
      controls: skillControls,
    })
    .optional(),
  image: uint.optional(),
  sampled_frame: uint.optional(),
})
const context = z.strictObject({
  fps: z.literal(24),
  language: z.enum(['zh', 'en']),
  slots: z.array(slot).min(1).max(24),
  options: z
    .array(
      z.strictObject({
        option: uint,
        tool: skillStamp.shape.tool,
        name: z.string(),
        styles: uint.optional(),
        points: z.array(cameraPoint).optional(),
        hold: z
          .strictObject({ edge: z.enum(['start', 'end']), frames: uint })
          .nullish(),
      }),
    )
    .max(12),
})
export const planOffer = offer
  .extend({
    model: model.nullable(),
    cost: trialCost,
    context,
    stills: z
      .array(
        z
          .string()
          .max(524288)
          .regex(/^\/9j\/[a-zA-Z0-9+/]+=*$/),
      )
      .max(8),
  })
  .refine((v) =>
    v.model
      ? v.budget.calls === 1 && v.cost.calls === 1
      : !v.stills.length && !v.budget.calls && !v.cost.calls,
  )
export const batchOffer = offer
  .extend({ entries: z.array(skillQuote).min(1).max(12) })
  .refine(
    ({ entries, budget }) =>
      unique(entries.map((e) => e.offer.id)) &&
      unique(entries.map((e) => e.direction.target_id)) &&
      entries.reduce((n, e) => n + e.offer.scope.cost.calls, 0) ===
        budget.calls,
  )
const step = z.object({
  target_id: id,
  shoot_id: id,
  source: tool,
  cost: trialCost,
  previous: z.boolean(),
  state: z.enum([
    'pending',
    'skipped',
    'active',
    'queued',
    'running',
    'complete',
    'partial',
    'failed',
    'uncertain',
    'recoverable',
    'stopped',
  ]),
})
const summary = z.object({
  id,
  kind: z.enum(['plan', 'batch']),
  state: z.enum([
    'queued',
    'sending',
    'running',
    'stopping',
    'pausing',
    'paused',
    'stopped',
    'ready',
    'failed',
    'uncertain',
    'partial',
    'complete',
  ]),
  revision_id: id,
  parent_id: id.nullable(),
  created_at: at,
  usage: usage.nullable(),
  title: z.string(),
  model: model.nullable(),
  error: z.string().nullable(),
})
export const projectHistory = z.object({
  items: z
    .array(summary.extend({ number: uint, count: uint, completed: uint }))
    .max(24),
  next: id.nullable(),
})
export const projectMission = summary
  .extend({
    updated_at: at,
    epoch: uint,
    scope,
    options: z.array(option).max(12),
    sent: z.boolean(),
    budget,
    proposal: proposal.nullable(),
    steps: z.array(step).max(12),
    draft: projectDraft.nullable(),
    remaining: offer
      .extend({
        routes: z
          .array(
            model.omit({ id: true }).extend({ shoot_id: id, seconds: uint }),
          )
          .max(6)
          .optional(),
      })
      .nullable(),
  })
  .refine((m) => {
    if (m.scope.revision_id !== m.revision_id) return false
    const targets = new Set(m.scope.targets)
    if (m.kind === 'batch')
      return (
        !!m.parent_id &&
        !!m.draft &&
        !m.proposal &&
        m.steps.length === m.draft.steps.length &&
        unique(m.steps.map((s) => s.shoot_id)) &&
        unique(m.steps.map((s) => s.target_id)) &&
        m.steps.every(
          (s) =>
            targets.has(s.target_id) &&
            m.draft?.steps.some(
              (d) => d.target_id === s.target_id && d.source === s.source,
            ),
        )
      )
    if (m.steps.length || m.draft || (m.state === 'ready') !== !!m.proposal)
      return false
    const beats = m.proposal?.beats
    return (
      !beats ||
      (beats.length === targets.size &&
        unique(beats.map((b) => b.target_id)) &&
        beats.every(
          (b) =>
            targets.has(b.target_id) &&
            (!b.source ||
              m.options.some(
                (o) => o.id === b.source && o.targets.includes(b.target_id),
              )),
        ))
    )
  })
export const missionDetail = z
  .object({
    mission: projectMission,
    baseline: z.array(beat).max(12).nullish(),
    shoots: z.array(shootReceipt).max(12),
    assets: z.array(assetSchema).max(48),
  })
  .refine(({ mission: m, shoots, assets, baseline }) => {
    if (
      baseline &&
      (!m.proposal ||
        !m.parent_id ||
        m.parent_id !== m.scope.previous_id ||
        !unique(baseline.map((s) => s.target_id)) ||
        baseline.some((s) => !m.scope.targets.includes(s.target_id)))
    )
      return false
    const known = new Set(assets.map((a) => a.id))
    return (
      unique(shoots.map((s) => s.id)) &&
      shoots.every(
        (s) =>
          s.scope.direction.revision_id === m.revision_id &&
          m.steps.some(
            (step) =>
              step.shoot_id === s.id &&
              step.target_id === s.scope.direction.target_id &&
              step.source === s.scope.skill?.id,
          ) &&
          s.items.every(
            (i) =>
              i.state !== 'complete' || (i.asset_id && known.has(i.asset_id)),
          ),
      )
    )
  })
export const assembly = previewSchema
  .omit({ proof: true })
  .extend({ document: cutSchema })
  .refine((v) => v.impact.duration === v.impact.previous_duration)
export const picks = z
  .array(z.strictObject({ shoot_id: id, variant: uint.max(3) }))
  .min(1)
  .max(12)
  .refine((a) => unique(a.map((s) => s.shoot_id)))

export type DirectorModel = z.infer<typeof directorModels>['items'][number]
export type DirectorField = z.infer<typeof field>
export type ProjectBrief = z.infer<typeof projectBrief>
export type MissionScope = ProjectBrief['scope']
export type PlanOffer = z.infer<typeof planOffer>
export type BatchOffer = z.infer<typeof batchOffer>
export type ApprovalOffer = z.infer<typeof offer>
export type Permission = z.infer<typeof permission>
export type Mission = z.infer<typeof projectMission>
export type MissionDetail = z.infer<typeof missionDetail>
export type MissionHistory = z.infer<typeof projectHistory>['items'][number]
export type MissionOption = z.infer<typeof option>
export type Decision = z.infer<typeof decision>
export type Suggestion = z.infer<typeof beat>
export type PickList = z.infer<typeof picks>
export type Assembly = z.infer<typeof assembly>
export const working = (m: Pick<Mission, 'state'>) =>
  ['queued', 'running', 'sending', 'pausing', 'stopping'].includes(m.state)
