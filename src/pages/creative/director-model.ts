import type { Revision } from '@/api/creative-document'
import type {
  ApprovalOffer,
  Decision,
  DirectorModel,
  Mission,
  MissionDetail,
  MissionScope,
  Permission,
  ProjectBrief,
  Suggestion,
} from '@/api/creative-missions'
import type { Consent } from '@/api/creative-shoots'
import type { Label } from './common'
import type { Subject } from './direction'
import { controls, fillTitles, projectMove } from './skill-model'
import { maxTrial } from './take-window'

export const maxTargets = 12
export const maxStills = 8
export const maxCalls = 6
export type Role = 'edit' | 'reference' | 'outside'
export type Row = Subject & { full: boolean }
export type Decisions = Record<string, Decision | null>
export type Choice = { variant: number; include: boolean }
export type Choices = Record<string, Choice>
export const allowed = (
  m: DirectorModel[],
  route: 'whole' | 'first' | 'ideas',
) => m.filter((x) => x.routes.includes(route))
export const hasFrames = (m: DirectorModel[], id: string | null) =>
  m.some((x) => x.id === id && x.vision)
export const durationCode = (n: number) => Number((n / 24).toFixed(2))
export function decorate(rev: Revision, items: Subject[]): Row[] {
  const full = new Set(
    rev.document.shots.filter((s) => s.takes.length >= 32).map((s) => s.id),
  )
  return items.map((s) => ({
    ...s,
    full: !!s.clip && full.has(s.clip.shot_id),
  }))
}
export function restricted(row: Row, image: string | null): Label | undefined {
  if (row.locked) return 'placement_locked'
  if (row.full) return 'take_limit'
  if (row.length > maxTrial) return 'daLong'
  if (row.layer?.kind === 'image' && !image) return 'daImageFirst'
  if (row.clip && row.length < 3 && !image) return 'daShort'
  return undefined
}
export function roleOf(scope: MissionScope, id: string): Role {
  return scope.targets.includes(id)
    ? 'edit'
    : scope.references.includes(id)
      ? 'reference'
      : 'outside'
}
export function assign(
  scope: MissionScope,
  id: string,
  role: Role,
): MissionScope {
  if (roleOf(scope, id) === role) return scope
  const targets = scope.targets.filter((k) => k !== id)
  const references = scope.references.filter((k) => k !== id)
  if (role === 'edit') targets.push(id)
  if (role === 'reference') references.push(id)
  if (targets.length > maxTargets || references.length > maxTargets)
    return scope
  return { ...scope, targets, references, previous_id: null }
}
export function initialScope(
  rows: Row[],
  rev: Revision,
  focus: string,
  language: 'zh' | 'en',
): MissionScope {
  const clips = rows.filter((r) => r.clip && !restricted(r, null))
  const focusRow = rows.find((r) => r.id === focus)
  const titles = rows.filter(
    (r) => r.layer?.kind === 'text' && !restricted(r, null),
  )
  const primary =
    focusRow?.layer && titles.length ? titles : clips.length ? clips : titles
  const at = primary.findIndex((r) => r.id === focus)
  const start = Math.max(0, Math.min(at, primary.length - 3))
  return {
    revision_id: rev.id,
    language,
    targets: primary.slice(start, start + 3).map((s) => s.id),
    references: [],
    fields: [],
    skills: [],
    image_id: null,
    video_id: null,
    previous_id: null,
  }
}
export function contextRows(rows: Row[], scope: MissionScope) {
  return rows.filter((row) => roleOf(scope, row.id) !== 'outside')
}
export function briefProblem(
  brief: ProjectBrief,
  models: DirectorModel[],
  rows: Row[],
): Label | undefined {
  const { model_id: model, goal, scope: s } = brief
  if (!s.targets.length) return 'daChoose'
  if (model && !allowed(models, 'ideas').some((m) => m.id === model))
    return 'model_unavailable'
  if (!model && s.methods?.uses.some((u) => u.pin.provider !== 'studio'))
    return 'method_model'
  if (model && !goal.trim()) return 'daNeedGoal'
  if (s.image_id && !allowed(models, 'whole').some((m) => m.id === s.image_id))
    return 'route_unavailable'
  if (s.video_id && !allowed(models, 'first').some((m) => m.id === s.video_id))
    return 'route_unavailable'
  const input = contextRows(rows, s)
  if (input.length !== s.targets.length + s.references.length)
    return 'mission_unavailable'
  if (s.fields.includes('frames')) {
    const frames = s.arc?.samples.length ?? input.filter((s) => s.clip).length
    if (!hasFrames(models, model) || frames < 1 || frames > maxStills)
      return 'mission_frames'
  }
  for (const row of input) {
    if (!s.targets.includes(row.id)) continue
    const problem = restricted(row, s.image_id)
    if (problem) return problem
  }
  return undefined
}
export function decisionsFor(m: Mission, edits: Decisions): Decision[] {
  return (
    m.proposal?.beats.flatMap((b) => {
      if (Object.hasOwn(edits, b.target_id))
        return edits[b.target_id] ? [edits[b.target_id]!] : []
      return b.source
        ? [
            {
              target_id: b.target_id,
              source: b.source,
              controls: b.controls,
              value: b.value,
            },
          ]
        : []
    }) ?? []
  )
}
export function replaceDecision(
  beat: Suggestion,
  id: string,
  row: Row,
  mission: Mission,
): Decision | null {
  const option = mission.options.find(
    (o) => o.id === id && o.targets.includes(row.id),
  )
  if (!option || beat.target_id !== row.id) return null
  if (id === beat.source)
    return {
      target_id: row.id,
      source: id,
      controls: beat.controls,
      value: beat.value,
    }
  if (!option.recipe) return null
  return {
    target_id: row.id,
    source: id,
    controls: controls(),
    value: option.tool === 'title/1' ? beat.value || row.name : '',
  }
}
export function projection(
  m: Mission | undefined,
  step: Decision | undefined,
  row: Row,
) {
  const recipe = m?.options.find((o) => o.id === step?.source)?.recipe
  if (!recipe || !step) return { keys: [], titles: [], problem: undefined }
  if (recipe.tool === 'camera/1')
    return {
      ...projectMove(recipe, step.controls, { start: 0, end: row.length }),
      titles: [],
    }
  const titles = fillTitles(recipe, step.value)
  const problem: Label | undefined = !step.value.trim()
    ? 'skill_value'
    : titles.some((v) => v.length > 280 || v.split('\n').length > 11)
      ? 'skill_fit'
      : undefined
  return { keys: [], titles, problem }
}
export function decisionProblem(
  m: Mission,
  steps: Decision[],
  rows: Row[],
): Label | undefined {
  if (!steps.length) return 'daNothing'
  if (
    steps.filter((s) => ['relight', 'animate'].includes(s.source)).length >
    maxCalls
  )
    return 'mission_call_limit'
  for (const step of steps) {
    const row = rows.find((r) => r.id === step.target_id)
    if (!row) return 'mission_unavailable'
    const issue = projection(m, step, row).problem
    if (issue) return issue
  }
  return undefined
}

export const completedVariants = (
  detail: MissionDetail | undefined,
  id: string,
) => {
  const shot = detail?.shoots.find((s) => s.id === id)
  return (
    shot?.items.flatMap((item, i) =>
      item.state === 'complete' && item.asset_id ? [i] : [],
    ) ?? []
  )
}
export function preferredVariant(options: number[], preferred?: number) {
  return preferred !== undefined && options.includes(preferred)
    ? preferred
    : options.at(0)
}

export function differs(prior: Suggestion, current?: Decision) {
  if (!current) return prior.source !== null
  return (
    prior.source !== current.source ||
    prior.value !== current.value ||
    prior.controls.strength !== current.controls.strength ||
    prior.controls.reverse !== current.controls.reverse ||
    prior.controls.mirror !== current.controls.mirror
  )
}

// A previous paid request is visible for comparison only. It cannot be reintroduced as a local edit.
export function restoreLocal(
  prior: Suggestion,
  row: Row,
  m: Mission,
): Decision | null | undefined {
  if (row.id !== prior.target_id || !m.scope.targets.includes(row.id))
    return undefined
  if (!prior.source) return null
  const tool = m.options.find(
    (o) => o.id === prior.source && o.targets.includes(row.id),
  )
  if (!tool?.recipe || !['title/1', 'camera/1'].includes(tool.recipe.tool))
    return undefined
  const decision = {
    target_id: row.id,
    source: prior.source,
    controls: prior.controls,
    value: prior.value,
  }
  return projection(m, decision, row).problem ? undefined : decision
}
export function picked(detail: MissionDetail, choices: Choices) {
  return detail.mission.steps.flatMap((s) => {
    const choice = choices[s.shoot_id]
    return choice?.include &&
      completedVariants(detail, s.shoot_id).includes(choice.variant)
      ? [{ shoot_id: s.shoot_id, variant: choice.variant }]
      : []
  })
}
export function permitted(o: ApprovalOffer, c: Consent, now: number) {
  return (
    o.expires * 1000 > now &&
    (!o.budget.metered || c.accept_metered) &&
    (!o.budget.unknown || c.accept_unknown) &&
    (!o.budget.previous || c.acknowledge_previous)
  )
}
export function grant(o: ApprovalOffer, c: Consent): Permission {
  const { calls, usd_micros, cny_micros, unpriced } = o.budget
  return {
    proof: o.proof,
    calls,
    usd_micros,
    cny_micros,
    unpriced,
    accept_metered: o.budget.metered && c.accept_metered,
    accept_unknown: o.budget.unknown && c.accept_unknown,
    acknowledge_previous: o.budget.previous && c.acknowledge_previous,
  }
}

export function stateLabel(
  state: Mission['state'] | Mission['steps'][number]['state'],
): Label {
  return (
    {
      queued: 'daQueued',
      running: 'daWorking',
      active: 'daWorking',
      sending: 'daSending',
      stopping: 'daStopping',
      pausing: 'daPausing',
      paused: 'daPaused',
      stopped: 'daStopped',
      complete: 'daComplete',
      failed: 'daFailed',
      uncertain: 'daUncertain',
      partial: 'daPartial',
      ready: 'daReady',
      skipped: 'daSkipped',
      pending: 'daPending',
      recoverable: 'daRecoverable',
    } as const
  )[state]
}
