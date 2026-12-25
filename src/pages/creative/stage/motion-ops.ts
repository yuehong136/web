import type {
  ContactSide,
  Contacts,
  MotionIntent,
} from '@/api/creative-contacts'
import {
  action,
  movementSchema,
  performanceSchema,
  type Channel,
  type MotionWindow,
  type PerformanceTake,
  type Tracks,
} from '@/api/creative-performance'
import type { ActingScore, ActingCue } from '@/api/creative-stage'
import { writable } from '@/pages/creative/stage/axes'
import { bound, emptyTake, setKeys } from '@/pages/creative/stage/curves'
import { FPS } from '@/pages/creative/timeline'

export const arms = (s: ContactSide) =>
  (
    [
      'clavicle',
      'lift',
      'open',
      'swivel',
      'bend',
      'roll',
      'wrist',
      'grip',
    ] as const
  ).map((k) => (k + s) as Channel)
export const support: Channel[] = [
  'shift',
  'rise',
  'depth',
  'turn',
  'strideL',
  'strideR',
  'kneeL',
  'kneeR',
  'heelL',
  'heelR',
  'stanceL',
  'stanceR',
]
export const hold = (s: ContactSide): Channel[] => [
  ...arms(s),
  'orbX',
  'orbZ',
  'float',
]
export function free(t: PerformanceTake, keys: Channel[]) {
  return keys.every((k) => !t.pins.includes(k))
}
export const targetIntent = {
  pgWalkAI: 'locomotion',
  pgSequence: 'sequence',
  pgRetime: 'retime',
} as const
export function motionTarget(key: string): MotionIntent | undefined {
  return key === 'pgWalkAI' || key === 'pgRetime' || key === 'pgSequence'
    ? targetIntent[key]
    : undefined
}

export function spanForGrip(
  t: PerformanceTake,
  start: number,
): MotionWindow | null {
  const g = t.contacts?.grasp
  if (!g || t.contacts?.clock || g.start === g.end) return null
  const tick = g.touch - ((start + g.touch) % FPS)
  const choice =
    tick >= 0 && tick <= g.start && tick + FPS > g.end && tick + FPS <= t.frames
      ? { start: tick, end: tick + FPS }
      : { start: g.start, end: g.end + 1 }
  return choice.end - choice.start <= 48 ? choice : null
}
export function available(
  t: PerformanceTake,
  mode: MotionIntent,
  w: MotionWindow | null,
  keys: Channel[],
) {
  if (
    t.frames > 144 ||
    t.frames < 36 ||
    !keys.length ||
    keys.some((k) => !action.includes(k))
  )
    return false
  const c = t.contacts,
    g = c?.grasp
  if (mode === 'retime') {
    if (
      !g ||
      c?.clock ||
      !w ||
      w.end - w.start > 48 ||
      w.start > g.start ||
      w.end <= g.end ||
      g.start === g.end
    )
      return false
    const required = arms(g.side)
    return (
      required.some(
        (k) => t.tracks[k] || t.pickups?.some((p) => p.tracks[k]),
      ) &&
      required.length === keys.length &&
      required.every((k) => keys.includes(k)) &&
      writable(t, keys, w).length === keys.length &&
      (g.touch - g.start >= 2 || g.end - g.lift >= 2)
    )
  }
  if (w) return false
  const gait = !c?.clock && support.every((k) => keys.includes(k))
  const hand = t.prop === 'right' ? 'R' : 'L'
  const prop =
    (t.prop === 'right' || t.prop === 'left') &&
    hold(hand).every((k) => keys.includes(k))
  if (mode === 'locomotion') return t.frames >= 60 && gait && (!g || prop)
  return (
    keys.includes('bow') ||
    (!g && arms(hand).every((k) => keys.includes(k))) ||
    !!(gait && (!g || prop))
  )
}

export function bodyOnly(tracks: Tracks): Tracks {
  const out: Tracks = {}
  for (const k of action) if (tracks[k]) out[k] = tracks[k]
  return out
}

export function toMovement(t: PerformanceTake, name: string, id: string) {
  const pickups = t.pickups
    ?.map((p) => ({ ...p, tracks: bodyOnly(p.tracks) }))
    .filter((p) => Object.keys(p.tracks).length)
  const result = movementSchema.safeParse({
    name,
    id,
    frames: t.frames,
    rig: t.rig,
    height: t.look.height,
    tracks: bodyOnly(t.tracks),
    ...(t.contacts ? { contacts: t.contacts } : {}),
    ...(pickups?.length ? { pickups } : {}),
  })
  return result.success ? result.data : undefined
}

export function updateContact(t: PerformanceTake, replace: Partial<Contacts>) {
  if (!t.contacts) return t
  const before = t.contacts
  const contacts = { ...before, ...replace }
  if (replace.floor !== undefined || ('floor' in replace && !contacts.floor)) {
    if (!free(t, support)) return t
  }
  if ('grasp' in replace && before.grasp && !free(t, hold(before.grasp.side)))
    return t
  if (!contacts.floor) delete contacts.floor
  if (!contacts.grasp) delete contacts.grasp
  const draft = {
    ...t,
    contacts: contacts.floor || contacts.grasp ? contacts : undefined,
  }
  if (!draft.contacts) delete draft.contacts
  return performanceSchema.safeParse(draft).success ? draft : t
}

export function defaultScore(action: ActingScore['action']): ActingScore {
  return {
    action,
    lead: 'L',
    travel_cm: 80,
    strength: 94,
    beat: action === 'collect' ? 27 : 47,
    facing: 12,
    accents: [],
  }
}

export const walks = (action: ActingScore['action']) =>
  action === 'walk' || action === 'approach' || action === 'cross'

// The frame at which a walk ends, as the engine counts it.
export function arrival(
  frames: number,
  action: ActingCue['action'],
  arrive?: number,
) {
  if (arrive !== undefined) return arrive
  return action === 'cross' ? Math.round((frames - 1) * 0.46) : frames - 1
}

// Eyes that wait for the stop need this long to find the prop.
export const LOOK = 14
type Path = Pick<ActingScore, 'action' | 'travel_cm'>
// The frames at which a walk may stop. A step takes ten frames or more, and the
// walking model also stands before its first step and after its last.
export function stops(t: PerformanceTake, move: Path, sampled = false) {
  if (!walks(move.action)) return null
  const cm = Math.round((move.travel_cm * t.look.height) / 100)
  const steps = cm <= 44 ? 2 : cm <= 83 ? 3 : 4
  const paces = bound(Math.round(move.travel_cm / 30) + 1, 2, 5)
  const first = Math.max(steps * 10, sampled ? paces * 13 : 0)
  const last = t.frames - 1 - (move.action === 'cross' ? 19 : 0)
  return first <= last ? { first, last } : null
}
export function fitStop(
  t: PerformanceTake,
  move: Path,
  arrive: number | undefined,
  sampled = false,
) {
  const range = arrive === undefined ? null : stops(t, move, sampled)
  return range ? bound(arrive!, range.first, range.last) : undefined
}

// The frame at which the last foot of a walk is down.
export function landed(floor: Contacts['floor']) {
  if (!floor || floor.L.length + floor.R.length <= 2) return undefined
  return Math.max(floor.L.at(-1)!.start, floor.R.at(-1)!.start) + 1
}

export function studyShots() {
  const a = setKeys(
    setKeys(
      emptyTake(120),
      { orbit: -26, elevation: 5, lens: 45, distance: 605, target: 96, pan: 3 },
      0,
    ),
    { orbit: -18, distance: 539 },
    119,
  )
  const b = setKeys(
    setKeys(
      emptyTake(120),
      {
        orbit: -10,
        elevation: 4,
        lens: 52,
        distance: 362,
        target: 124,
        pan: 12,
      },
      0,
    ),
    { orbit: 0, elevation: 2, distance: 268, target: 143, pan: 9 },
    119,
  )
  return [a, b]
}
