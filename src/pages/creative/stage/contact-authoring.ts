import type { ContactSide, FootPlant, Grip } from '@/api/creative-contacts'
import {
  performanceSchema,
  type PerformanceTake,
} from '@/api/creative-performance'
import {
  free,
  hold,
  support,
  updateContact,
} from '@/pages/creative/stage/motion-ops'
import { bound } from '@/pages/creative/stage/curves'
import { palm, palmHeight } from '@/pages/creative/stage/supports'
import type { ActorSkin } from '@/pages/creative/stage/skin'

type Footmark = Pick<FootPlant, 'x' | 'z' | 'yaw'>
type Handmark = Pick<Grip, 'x' | 'y' | 'z' | 'side'>
export type AnchorsAt = { L: Footmark; R: Footmark; grip?: Handmark }
const mm = (value: number) => Math.round(value * 1000)

// Use the evaluated actor including stature and bind offsets. World positions never come from screen pixels.
export function captureAnchors(
  skin: ActorSkin,
  prop: PerformanceTake['prop'],
  yaw: number,
): AnchorsAt {
  const foot = (joint: string) => {
    const p = skin.point(joint)
    return { x: mm(p.x), z: mm(p.z), yaw: bound(Math.round(yaw), -150, 150) }
  }
  const result: AnchorsAt = { L: foot('LeftFoot'), R: foot('RightFoot') }
  if (prop === 'left' || prop === 'right') {
    const side = prop === 'left' ? 'L' : 'R'
    const p = palm(skin, side === 'L' ? 'LeftHand' : 'RightHand')
    result.grip = { side, x: mm(p.x), y: mm(p.y + palmHeight), z: mm(p.z) }
  }
  return result
}
function accept(t: PerformanceTake, contacts: PerformanceTake['contacts']) {
  const draft = { ...t, contacts }
  return performanceSchema.safeParse(draft).success ? draft : t
}
export function plantFeet(t: PerformanceTake, at: AnchorsAt) {
  if (t.contacts?.floor || t.contacts?.clock || !free(t, support)) return t
  const row = (v: Footmark) => [{ ...v, start: 0, end: t.frames }]
  return accept(t, {
    ...t.contacts,
    version: 'contacts/1',
    floor: { L: row(at.L), R: row(at.R), clearance: 60 },
  })
}
export function plantHand(t: PerformanceTake, at: AnchorsAt, frame: number) {
  const g = at.grip
  if (
    !g ||
    frame < 1 ||
    frame > t.frames - 3 ||
    t.contacts?.grasp ||
    t.contacts?.clock ||
    !free(t, hold(g.side))
  )
    return t
  const lift = Math.min(frame + 5, t.frames - 2)
  return accept(t, {
    ...t.contacts,
    version: 'contacts/1',
    grasp: {
      ...g,
      start: Math.max(0, frame - 8),
      touch: frame,
      lift,
      end: Math.min(lift + 10, t.frames - 1),
    },
  })
}
export function splitPlant(
  t: PerformanceTake,
  side: ContactSide,
  index: number,
  frame: number,
) {
  const floor = t.contacts?.floor
  if (!floor || t.contacts?.clock) return t
  const row = floor[side],
    p = row[index]
  if (!p || p.start + 3 > frame || frame >= p.end || row.length >= 10) return t
  // Lift for up to eight frames. The entire swing must be covered by the supporting leg.
  const support = floor[side === 'L' ? 'R' : 'L'].find(
    (q) => q.start <= frame - 2 && q.end >= frame,
  )
  if (!support) return t
  const end = Math.max(p.start + 1, frame - 8, support.start)
  const steps = row.slice()
  steps.splice(index, 1, { ...p, end }, { ...p, start: frame })
  return updateContact(t, { floor: { ...floor, [side]: steps } })
}

export function joinPlant(
  t: PerformanceTake,
  side: ContactSide,
  index: number,
) {
  const floor = t.contacts?.floor
  if (!floor || t.contacts?.clock || index < 1) return t
  const row = floor[side],
    p = row[index]
  if (!p) return t
  const steps = row.slice()
  steps.splice(index - 1, 2, { ...row[index - 1], end: p.end })
  return updateContact(t, { floor: { ...floor, [side]: steps } })
}
