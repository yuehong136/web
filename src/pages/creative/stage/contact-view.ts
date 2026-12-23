import { useState } from 'react'
import {
  contactTime,
  type Contacts,
  type FootPlant,
  type ContactSide,
  type Grip,
} from '@/api/creative-contacts'
import type { PerformanceTake } from '@/api/creative-performance'
import { bound } from '@/pages/creative/stage/curves'
import {
  free,
  hold,
  support,
  updateContact,
} from '@/pages/creative/stage/motion-ops'
import type { Stage } from '@/pages/creative/stage/use-stage'

export const sections = ['pgClips', 'pgTouches', 'pgMap'] as const
export type MotionSection = (typeof sections)[number]
export type Effector = ContactSide | 'grasp'
export type Target = { lane: Effector; index: number }
export const matching = (a: Target | undefined, b: Target) =>
  a?.lane === b.lane && a.index === b.index
export function useContactView(id: string) {
  const [state, write] = useState<{
    id: string
    page: MotionSection
    point?: Target
  }>()
  const current = state?.id === id ? state : undefined
  function open(page: MotionSection, point?: Target) {
    write({ id, page, point })
  }
  return { section: current?.page ?? 'pgClips', point: current?.point, open }
}

// A cut can skip a source tick or repeat it more than once. Return a half-open span on the actual shot.
export function localSpan(
  c: Contacts,
  frames: number,
  start: number,
  end: number,
) {
  if (!c.clock)
    return start < end && start < frames
      ? { start, end: Math.min(end, frames) }
      : null
  const ticks = c.clock.ticks
  const from = ticks.findIndex((t) => t >= start && t < end)
  return from < 0
    ? null
    : {
        start: from,
        end: ticks.findLastIndex((t) => t >= start && t < end) + 1,
      }
}
export function pinFree(t: PerformanceTake, lane: Effector) {
  const g = t.contacts?.grasp
  return lane === 'grasp' ? !!g && free(t, hold(g.side)) : free(t, support)
}
export function moveTarget(
  t: PerformanceTake,
  point: Target,
  patch: Partial<FootPlant & Grip>,
) {
  const { lane, index } = point
  const c = t.contacts
  if (!c) return t
  if (lane === 'grasp')
    return c.grasp ? updateContact(t, { grasp: { ...c.grasp, ...patch } }) : t
  const fl = c.floor
  if (!fl?.[lane][index]) return t
  const row = fl[lane].map((p, i) => (i === index ? { ...p, ...patch } : p))
  return updateContact(t, { floor: { ...fl, [lane]: row } })
}
export function pickContact(s: Stage, point: Target) {
  const c = s.take.contacts
  if (!c || s.active || s.audition) return
  s.pause()
  s.visit('pgMoves')
  const { lane, index } = point
  s.anchors.open('pgTouches', { lane, index })
  const at = contactTime(c, s.frame)
  if (lane === 'grasp') {
    const g = c.grasp
    if (g) {
      s.track(g.side === 'L' ? 'gripL' : 'gripR')
      const segment = localSpan(c, s.frames, g.touch, g.lift + 1)
      if (g.touch !== g.end && segment && (at < g.touch || at > g.lift))
        s.seek(segment.start)
    }
  } else {
    s.track(lane === 'L' ? 'heelL' : 'heelR')
    const p = c.floor?.[lane][index]
    if (p && (at < p.start || at >= p.end)) {
      const local = localSpan(c, s.frames, p.start, p.end)
      if (local) s.seek(local.start)
    }
  }
}
// Jump to the sample on the displayed clock, even for a trimmed, retimed clip.
// Selecting a block may first move to its onset, so seek the exact peak last.
export function locateContact(s: Stage, lane: Effector, frame: number) {
  if (!s.take.contacts || frame < 0 || frame >= s.frames) return
  const block = contactBlocks(s.take.contacts, s.frames).find(
    (v) => v.lane === lane && v.start <= frame && frame < v.end,
  )
  if (block && !s.active && !s.audition && !s.compare) pickContact(s, block)
  s.pause()
  s.seek(frame)
}

export function dragContact(
  s: Stage,
  point: Target,
  x: number,
  y: number,
  z: number,
  id: number,
) {
  if (!s.editable || s.selected || s.playing || !pinFree(s.take, point.lane))
    return
  const mm = (v: number) => bound(Math.round(v * 1000), -2500, 2500)
  const patch = {
    x: mm(x),
    z: mm(z),
    ...(point.lane === 'grasp' ? { y: bound(mm(y), 600, 1900) } : {}),
  }
  s.change((t) => moveTarget(t, point, patch), 'anchor-' + id)
}

export type ContactBlock = Target & {
  gripState?: 'pgOnTable' | 'pgInHand' | 'pgNoHoldSample'
  start: number
  end: number
  onset: number
  release: number
}
export const namesForContact = {
  L: 'pgPlantL',
  R: 'pgPlantR',
  grasp: 'pgPalm',
} as const
export function contactBlocks(c: Contacts, frames: number) {
  const items: ContactBlock[] = []
  const grip = c.grasp
  if (grip) {
    const body = localSpan(c, frames, grip.start, grip.end + 1)
    const sub =
      grip.start !== grip.end && body ? body : { start: 0, end: frames }
    const contact =
      grip.start === grip.end
        ? null
        : localSpan(c, frames, grip.touch, grip.lift + 1)
    const state = contact
      ? undefined
      : !grip.end || contactTime(c, 0) > grip.lift
        ? 'pgInHand'
        : contactTime(c, frames - 1) < grip.touch
          ? 'pgOnTable'
          : 'pgNoHoldSample'
    items.push({
      lane: 'grasp',
      index: 0,
      ...sub,
      gripState: state,
      onset: contact?.start ?? sub.start,
      release: (contact?.end ?? sub.end) - 1,
    })
  }
  for (const lane of ['L', 'R'] as const) {
    c.floor?.[lane].forEach((step, index) => {
      const sub = localSpan(c, frames, step.start, step.end)
      if (sub)
        items.push({
          lane,
          index,
          ...sub,
          onset: sub.start,
          release: sub.end - 1,
        })
    })
  }
  return items
}
export function chooseBlock(
  blocks: ContactBlock[],
  selected: Target | undefined,
  frame: number,
) {
  const all = blocks.filter((b) => !selected || selected.lane === b.lane)
  return (
    (selected && all.find((b) => matching(b, selected))) ??
    all.find(
      (p) =>
        frame >= p.start && frame < p.end && p.lane === 'grasp' && !p.gripState,
    ) ??
    all
      .filter((v) => frame >= v.start && frame < v.end)
      .sort((a, b) => b.start - a.start)[0] ??
    all.find((v) => v.start >= frame) ??
    all.at(-1) ??
    blocks[0]
  )
}
