import type { MotionIntent } from '@/api/creative-contacts'
import {
  arms,
  available,
  motionTarget,
} from '@/pages/creative/stage/motion-ops'
import type { Plan, Receipt } from '@/api/creative-jobs'
import {
  channels,
  ranges,
  type MotionWindow,
  type Channel,
  type Dolly,
  type PerformanceTake,
} from '@/api/creative-performance'
import type { ActingCue, StageChoice, StageOptions } from '@/api/creative-stage'
import { matchesPerformance } from '@/api/creative-checksum'
import { writable, scopeFor } from '@/pages/creative/stage/axes'
import { overlay } from '@/pages/creative/stage/curves'

// A wrist correction never gives the model a way to move the elbow, prop, or camera.
export const limits = {
  pgEntire: channels,
  pgAct: ranges.action,
  pgWalkAI: ranges.action,
  pgSequence: ranges.action,
  pgRetime: [],
  pgPropOnly: ['orb', 'float', 'orbX', 'orbZ'],
  pgLeft: ['rollL', 'wristL', 'gripL'],
  pgRight: ['rollR', 'wristR', 'gripR'],
  pgCamera: ranges.camera,
  pgDolly: ['distance'],
  pgLight: ranges.light,
  pgOnly: [],
} satisfies Record<string, readonly Channel[]>
export type Limit = keyof typeof limits
export const targets = Object.keys(limits) as Limit[]
export type Brief = {
  text: string
  cue?: ActingCue
  example?: string
  // The one sentence for two takes. It outlives a failed call.
  takes?: string
  model: string
  target: Limit
  methods?: string[]
}
export const initialBrief: Brief = { text: '', model: '', target: 'pgEntire' }

export function bounds(
  take: PerformanceTake,
  target: Limit,
  lane: Channel,
  window: MotionWindow | null,
) {
  const requested =
    target === 'pgOnly'
      ? [lane]
      : target === 'pgRetime' && take.contacts?.grasp
        ? arms(take.contacts.grasp.side)
        : limits[target]
  const mode = motionTarget(target)
  if (mode && !available(take, mode, window, writable(take, requested, window)))
    return []
  return writable(take, requested, window)
}

export function possible(skills: StageChoice[], explicit?: string[]) {
  const selected = explicit
    ? skills.filter((c) => explicit.includes(c.pin.version_id))
    : skills.slice(0, 4)
  // Removed grants can't silently authorize another version.
  if (
    !selected.length ||
    selected.length > 4 ||
    new Set(selected.map((c) => c.name)).size !== selected.length ||
    (explicit && selected.length !== explicit.length)
  )
    return []
  return selected
}

export function makePlan(
  input: Pick<
    Plan,
    'language' | 'revision_id' | 'clip_id' | 'model_id' | 'goal'
  >,
  source: PerformanceTake,
  window: MotionWindow | null,
  allowed: Channel[],
  signed?: { skills: StageChoice[]; asset: string },
  dolly?: Dolly,
  mode?: MotionIntent,
  cue?: ActingCue,
): Plan | null {
  const goal = input.goal.trim()
  const [first, ...extra] = signed?.skills ?? []
  if (
    !goal ||
    goal.length > 1800 ||
    !input.model_id ||
    !input.clip_id ||
    !allowed.length ||
    (mode && (!signed || dolly || !available(source, mode, window, allowed))) ||
    (dolly &&
      (!signed ||
        allowed.length !== 1 ||
        allowed[0] !== 'distance' ||
        dolly.minimum_cm.length !==
          (window ? window.end - window.start : source.frames))) ||
    (signed && (!first || !signed.asset || extra.length > 3)) ||
    writable(source, allowed, window).length !== allowed.length
  )
    return null
  return {
    ...input,
    goal,
    assets: [],
    motion: {
      scope: scopeFor(allowed),
      source,
      ...(dolly ? { dolly } : {}),
      ...(mode ? { intent: mode } : {}),
      ...(cue && (mode === 'sequence' || mode === 'locomotion') ? { cue } : {}),
      channels: allowed,
      ...(window ? { window } : {}),
    },
    ...(first
      ? {
          blender: first.pin,
          asset: signed!.asset,
          alternatives: extra.map((c) => c.pin),
        }
      : {}),
    confirm_one_call: true,
  }
}

export function conflict(job: Receipt, config: StageOptions, rig: string) {
  const d = job.directive
  if (!d) return 'performance_skill_changed'
  if (config.engine !== d.engine || config.build !== d.build)
    return 'pgEngineChanged'
  if (!config.cast.some((c) => c.rig === rig && c.asset === d.asset))
    return 'performance_asset_changed'
  return chosen(job, config, rig) ? null : 'performance_skill_changed'
}

export function chosen(
  job: Receipt,
  config: StageOptions | undefined,
  rig: string,
) {
  const d = job.directive
  if (
    !d ||
    !config ||
    d.build !== config.build ||
    d.engine !== config.engine ||
    !config.cast.some((c) => c.rig === rig && c.asset === d.asset)
  )
    return undefined
  return config.choices.find(
    (c) =>
      c.name === d.skill &&
      c.pin.version === d.version &&
      c.pin.digest === d.digest &&
      c.rigs.includes(rig),
  )
}

export async function verifyDirection(
  job: Receipt,
  source: PerformanceTake,
  id: string,
  revision: string,
) {
  const m = job.motion
  if (
    job.state !== 'complete' ||
    !m?.patch ||
    job.clip_id !== id ||
    job.revision_id !== revision ||
    !(await matchesPerformance(source, m.base))
  )
    return null
  const allowed = writable(
    source,
    m.channels ?? ranges[m.scope],
    m.window ?? null,
  )
  if (m.intent) {
    const tools = {
      locomotion: 'generate_locomotion',
      sequence: 'compose_movement',
      retime: 'retime_grasp',
    }
    if (
      !available(source, m.intent, m.window ?? null, allowed) ||
      job.directive?.tool !== tools[m.intent]
    )
      return null
    if (m.intent === 'retime') {
      const was = source.contacts,
        now = m.patch.contacts,
        old = was?.grasp,
        g = now?.grasp
      if (
        !old ||
        !g ||
        !was ||
        !now ||
        old.touch === g.touch ||
        old.touch - g.touch !== old.lift - g.lift ||
        JSON.stringify({
          ...was,
          grasp: { ...old, touch: g.touch, lift: g.lift },
        }) !== JSON.stringify(now)
      )
        return null
    }
  }
  if (!channels.every((k) => !m.patch!.tracks[k] || allowed.includes(k)))
    return null
  const draft = overlay(source, m.patch)
  if (
    !draft ||
    (job.directive &&
      !(await matchesPerformance(draft, job.directive.approval)))
  )
    return null
  return draft
}

export function outputSize(
  format: 'wide' | 'tall' | 'square',
  quality: 'fine' | 'review',
) {
  const side = quality === 'fine' ? [960, 540, 720] : [672, 378, 504]
  const [width, height, square] = side
  return (
    format === 'square'
      ? [square, square]
      : format === 'tall'
        ? [height, width]
        : [width, height]
  ).join(' × ')
}
