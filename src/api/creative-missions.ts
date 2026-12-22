import { z } from 'zod'
import { methodScope, methodContext } from '@/api/skill-use-contract'
import {
  arc,
  citedImage,
  retainedStamp,
  findings,
  sequence,
  transitions,
} from '@/api/creative-evidence'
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
  keptTake,
  batchEntry,
  trialCost,
} from '@/api/creative-shoots'

const uint = z.number().int().nonnegative()
const proof = z.string().regex(/^[0-9a-f]{64}$/)
const at = z.string().datetime({ offset: true })
const unique = (values: string[]) => new Set(values).size === values.length
const targets = z.array(id).max(36).refine(unique)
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
    targets,
    arc: arc.optional(),
    inspect_id: id.optional(),
    reframe: z.array(id).min(1).max(3).refine(unique).optional(),
    references: ids,
    fields: z.array(field).max(4).refine(unique),
    skills: z.array(id).max(6).refine(unique),
    methods: methodScope.optional(),
    image_id: id.nullable(),
    video_id: id.nullable(),
    previous_id: id.nullable(),
  })
  .refine(
    (v) => v.targets.length > 0 && unique([...v.targets, ...v.references]),
  )
  .refine((s) => {
    if (s.methods) {
      const ids = [
        ...s.skills,
        ...s.methods.uses
          .filter((u) => u.pin.provider === 'studio')
          .map((u) => u.pin.skill_id),
      ]
      if (
        s.inspect_id ||
        s.image_id ||
        s.video_id ||
        ids.length > 6 ||
        !unique(ids)
      )
        return false
    }
    if (
      s.reframe &&
      (!s.inspect_id || s.reframe.some((t) => !s.targets.includes(t)))
    )
      return false
    if (s.inspect_id)
      return (
        s.targets.length <= 3 &&
        !s.arc &&
        !s.previous_id &&
        !s.references.length &&
        !s.skills.length &&
        !s.image_id &&
        !s.video_id &&
        s.fields.includes('frames') &&
        s.fields.every((f) => ['frames', 'looks'].includes(f))
      )
    if (!s.arc) return s.targets.length <= 12
    const { samples, auto_trial } = s.arc
    return (
      unique(samples) &&
      samples.every((x) => s.targets.includes(x) || s.references.includes(x)) &&
      !!samples.length === s.fields.includes('frames') &&
      (!auto_trial || (!s.image_id && !s.video_id))
    )
  })
const model = shootAdapter.omit({ routes: true })
export const directorModels = z.object({
  items: z.array(
    shootAdapter.extend({
      vision: z.boolean(),
      review: z.boolean().optional(),
      repair: z.boolean().optional(),
    }),
  ),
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
      : !s.methods?.uses.some((u) => u.pin.provider !== 'studio') &&
        !goal &&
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
/** Reconcile every approval surface with the same line items, including pauses.
 * A metered call with no amount needs both the metering and missing price warnings. */
function matchesBudget(
  b: z.infer<typeof budget>,
  lines: ReadonlyArray<{ cost: z.infer<typeof trialCost>; previous: boolean }>,
) {
  let calls = 0
  let unpriced = 0
  let usd = 0
  let cny = 0
  let metered = false
  let unknown = false
  for (const { cost } of lines) {
    if (!cost.calls) continue
    if (cost.basis === 'local') return false
    calls += cost.calls
    if (cost.basis === 'estimate' || cost.basis === 'metered') metered = true
    if (cost.basis === 'unknown') unknown = true
    if (cost.currency === null || cost.amount_micros === null)
      unpriced += cost.calls
    else if (cost.currency === 'USD') usd += cost.amount_micros
    else cny += cost.amount_micros
  }
  return (
    calls === b.calls &&
    unpriced === b.unpriced &&
    usd === b.usd_micros &&
    cny === b.cny_micros &&
    metered === b.metered &&
    (unknown || unpriced > 0) === b.unknown &&
    lines.some((line) => line.previous) === b.previous
  )
}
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
  beats: z.array(beat).min(1).max(36),
  links: transitions.optional(),
  findings: findings.optional(),
})
const option = skillStamp
  .extend({ targets, recipe: skillPackage.shape.recipe.nullable() })
  .refine((s) =>
    s.recipe
      ? s.recipe.tool === s.tool
      : s.tool === 'look/1' || s.tool === 'animate/1',
  )
export const projectDraft = z
  .strictObject({
    reuse_from: id.optional(),
    steps: z.array(decision).min(1).max(36),
  })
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
        thread: uint.positive().optional(),
        version: uint.positive().optional(),
        previous_slot: uint.positive().nullable().optional(),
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
  evidence: z.array(citedImage).min(1).max(3).optional(),
})
const context = z.strictObject({
  fps: z.literal(24),
  language: z.enum(['zh', 'en']),
  slots: z.array(slot).min(1).max(48),
  sequence: sequence.optional(),
  methods: z.array(methodContext).min(1).max(4).optional(),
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
    reframe: scope.shape.reframe,
    repair_rule: z.literal('framing/1').optional(),
    context,
    stills: z
      .array(
        z
          .string()
          .max(524288)
          .regex(/^\/9j\/[a-zA-Z0-9+/]+=*$/),
      )
      .max(12),
  })
  .refine(
    (v) =>
      matchesBudget(v.budget, [
        { cost: v.cost, previous: !!v.model && v.budget.previous },
      ]) && (v.model ? v.cost.calls === 1 : !v.stills.length && !v.cost.calls),
  )
export const batchOffer = offer
  .extend({ entries: z.array(batchEntry).min(1).max(36) })
  .refine(
    ({ entries, budget }) =>
      unique(entries.map((e) => e.offer.id)) &&
      unique(entries.map((e) => e.direction.target_id)) &&
      matchesBudget(
        budget,
        entries.map(({ offer: { scope } }) => ({
          cost: scope.cost,
          previous: scope.previous_unknown,
        })),
      ),
  )
const step = z.object({
  restart_local: z.literal(true).optional(),
  reused: retainedStamp.optional(),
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
    .array(
      summary.extend({
        mode: z.enum(['edit', 'sequence', 'review']).optional(),
        number: uint,
        count: uint,
        completed: uint,
      }),
    )
    .max(24),
  next: id.nullable(),
})
export const projectMission = summary
  .extend({
    updated_at: at,
    trial_id: id.nullish(),
    epoch: uint,
    event_seq: z.number().int().positive().optional(),
    scope,
    options: z.array(option).max(12),
    sent: z.boolean(),
    budget,
    proposal: proposal.nullable(),
    steps: z.array(step).max(36),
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
    if (
      m.trial_id &&
      (m.kind !== 'plan' ||
        (!m.scope.arc?.auto_trial && !m.scope.reframe) ||
        m.trial_id === m.id)
    )
      return false
    if (m.kind === 'batch') {
      if (!matchesBudget(m.budget, m.steps)) return false
      if (
        m.steps.some(
          (s) =>
            s.restart_local &&
            (s.reused || s.previous || s.cost.calls || m.budget.calls),
        )
      )
        return false
      if (m.remaining) {
        const rest = m.steps.filter((s) => s.state === 'pending')
        if (
          m.state !== 'paused' ||
          !rest.length ||
          !matchesBudget(m.remaining.budget, rest)
        )
          return false
        const routes = m.remaining.routes
        if (routes) {
          const paid = rest.filter((s) => s.cost.calls)
          if (
            routes.length !== paid.length ||
            !unique(routes.map((r) => r.shoot_id)) ||
            !routes.every((r) => paid.some((s) => s.shoot_id === r.shoot_id))
          )
            return false
        }
      }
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
            (!s.reused ||
              (s.reused.batch_id === m.draft?.reuse_from &&
                s.reused.batch_id !== m.id &&
                s.reused.shoot_id === s.shoot_id &&
                s.reused.target_id === s.target_id &&
                s.state === 'complete' &&
                !s.cost.calls &&
                !s.previous)) &&
            m.draft?.steps.some(
              (d) => d.target_id === s.target_id && d.source === s.source,
            ),
        )
      )
    }
    if (
      m.remaining ||
      m.steps.length ||
      m.draft ||
      (m.state === 'ready') !== !!m.proposal
    )
      return false
    const beats = m.proposal?.beats
    if (m.proposal) {
      const { findings, links } = m.proposal
      if (!!m.scope.inspect_id !== !!findings || !!m.scope.arc !== !!links)
        return false
      if (
        findings &&
        (m.parent_id !== m.scope.inspect_id ||
          findings.length !== beats?.length ||
          !findings.every(
            (f, i) =>
              f.target_id === beats[i].target_id &&
              (!beats[i].source ||
                (['watch', 'defect'].includes(f.framing) &&
                  m.options.some(
                    (o) => o.id === beats[i].source && o.tool === 'camera/1',
                  ))),
          ))
      )
        return false
    }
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
    baseline: z.array(beat).max(36).nullish(),
    shoots: z.array(shootReceipt).max(36),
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
      m.steps.every(
        ({ reused: r }) =>
          !r ||
          (shoots.some((s) => s.id === r.shoot_id && keptTake(r, s)) &&
            assets.some((a) => a.id === r.asset_id && a.digest === r.digest)),
      ) &&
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
  .max(36)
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
