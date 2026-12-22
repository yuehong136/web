import { compactStage } from '@/pages/creative/stage/use-stage-layout'
import { deferRefresh } from '@/pages/creative/refresh-guard'
import { expect, it } from 'vitest'
import { channels, performanceSchema } from '@/api/creative-performance'
import { lanSequence } from '@/pages/creative/stage/lan-scene'
import {
  at,
  evaluate,
  omitPickup,
  pin,
  overlay,
} from '@/pages/creative/stage/curves'
import {
  curve,
  between,
  secondAt,
  writable,
  groupNames,
  channelsOf,
  scopeFor,
} from '@/pages/creative/stage/axes'
import {
  writePose,
  togglePoint,
  shiftPoint,
} from '@/pages/creative/stage/pickup'
import { stageChanged, switchStage } from '@/pages/creative/stage/address'

it('moves curves into the inspector when application chrome leaves little vertical space', () => {
  expect(compactStage(0, 0)).toBe(false)
  expect(compactStage(780, 324)).toBe(true)
  expect(compactStage(1440, 442)).toBe(true)
  expect(compactStage(320, 493)).toBe(true)
  expect(compactStage(390, 738)).toBe(false)
  expect(compactStage(1219, 656)).toBe(false)
})
const base = lanSequence()[1]
const w = secondAt(36, base.frames, 120)
it('keeps a local elbow pickup entirely within second seven and preserves the source curves', () => {
  expect(w).toEqual({ start: 24, end: 48 })
  expect(between(47, 24, 120)).toEqual(w)
  expect(secondAt(0, 16, 134)).toEqual({ start: 0, end: 10 })
  expect(secondAt(15, 16, 134)).toEqual({ start: 10, end: 16 })
  const draft = writePose(base, w, { bendL: 63 }, 36)
  expect(at(draft, 'bendL', 36)).toBe(63)
  expect(draft.tracks).toBe(base.tracks)
  expect(draft.look).toBe(base.look)
  expect(shiftPoint(draft, w, 'bendL', 36, 51, 90)).toBe(draft)
  const moved = shiftPoint(draft, w, 'bendL', 36, 39, 69)
  expect(at(moved, 'bendL', 39)).toBe(69)
  const grip = writePose(moved, w, { gripL: 61 }, 36)
  expect(grip.pickups).toHaveLength(1)
  expect(grip.pickups?.[0].tracks.bendL).toBe(moved.pickups?.[0].tracks.bendL)
  expect(omitPickup(grip, w)).toEqual(base)
  expect(curve(base, 'bendL')).not.toBe(curve(moved, 'bendL'))
  for (let f = 0; f < 120; f++) {
    const prev = evaluate(base, f),
      actual = evaluate(moved, f)
    if (f >= 24 && f < 48) prev.bendL = actual.bendL
    expect(actual).toEqual(prev)
  }
})
it('does not widen a conflicting or locked selection', () => {
  const locked = pin(base, 'bendL')
  expect(writePose(locked, w, { bendL: 77 }, 36)).toBe(locked)
  expect(togglePoint(locked, w, 'bendL', 36)).toBe(locked)
  const draft = writePose(base, w, { bendL: 63 }, 36)
  const other = { start: 36, end: 60 }
  expect(writable(draft, ['bendL', 'wristL'], other)).toEqual(['wristL'])
  expect(writable(draft, ['bendL'], w)).toEqual(['bendL'])
  expect(() => writePose(draft, other, { bendL: 17 }, 41)).toThrow(
    'performance_overlap',
  )
  expect(() => writePose(draft, w, { gripL: 6 }, 48)).toThrow(
    'performance_outside',
  )
  const diff = overlay(draft, {
    note: 'hand',
    window: other,
    scope: 'action',
    tracks: { gripL: [{ frame: 39, value: 40, ease: 'smooth' }] },
  })
  expect(performanceSchema.safeParse(diff).success).toBe(true)
  expect(groupNames.flatMap((g) => channelsOf(g)).sort()).toEqual(
    [...channels].sort(),
  )
  expect(scopeFor(['bendL', 'wristL'])).toBe('action')
  expect(scopeFor(['distance', 'sun'])).toBe('scene')
})
it('changes workspace without discarding a local cut only for the exact same project and branch', () => {
  const from = {
    pathname: '/creative/123',
    hash: '',
    search: '?branch=456',
    state: null,
    key: 'k',
  }
  const to = { ...from, search: switchStage(from.search, true) }
  expect(stageChanged(from, to)).toBe(true)
  expect(stageChanged(to, from)).toBe(true)
  expect(stageChanged(from, { ...to, pathname: '/creative/789' })).toBe(false)
  expect(stageChanged(from, { ...to, search: '?branch=789&stage=3d' })).toBe(
    false,
  )
  expect(stageChanged({ ...from, search: '?mission=7' }, to)).toBe(false)
})

it('defers dev-server reloads in a dirty editor without persisting project data', async () => {
  const hooks = new Map<string, () => Promise<void>>()
  const release = deferRefresh({
    on: (k, fn) => {
      hooks.set(k, fn)
    },
    off: (k) => {
      hooks.delete(k)
    },
  })
  let done = false
  const all = Promise.all([...hooks.values()].map((fn) => fn())).then(() => {
    done = true
  })
  await Promise.resolve()
  expect(hooks.size).toBe(2)
  expect(done).toBe(false)
  release?.()
  await all
  expect(done).toBe(true)
  expect(hooks.size).toBe(0)
  expect(deferRefresh(undefined)).toBeUndefined()
})
