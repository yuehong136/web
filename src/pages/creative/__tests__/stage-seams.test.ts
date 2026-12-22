// @vitest-environment node
import { expect, it } from 'vitest'
import {
  action,
  performanceSchema,
  views,
  type PerformanceTake,
} from '@/api/creative-performance'
import { emptyTake, at, setKeys, pin } from '@/pages/creative/stage/curves'
import { lanSequence } from '@/pages/creative/stage/lan-scene'
import { boundary, align } from '@/pages/creative/stage/seams'
import { writePose } from '@/pages/creative/stage/pickup'
import type { Segment } from '@/pages/creative/timeline'

function neighbor(performance: PerformanceTake): Segment {
  return {
    clip: {
      id: 'c',
      shot_id: 's',
      take_id: null,
      in_frame: 0,
      frames: performance.frames,
      performance,
      fit: 'contain',
      locked: false,
    },
    shot: { title: 'Other', id: 's', takes: [], scene: '', note: '' },
    start: 0,
    end: performance.frames,
    index: 0,
  }
}
it('keeps the actor clock continuous across all three windows and permits camera cuts', () => {
  const shots = lanSequence()
  for (const [i, take] of shots.entries()) {
    expect(performanceSchema.safeParse(take).success).toBe(true)
    if (!i) continue
    const prev = shots[i - 1]
    for (const k of action) expect(at(take, k, 0), k).toBe(at(prev, k, 119))
    expect(boundary(take, neighbor(prev), 'in')?.differences).toEqual([])
    expect(views.some((k) => at(take, k, 0) !== at(prev, k, 119))).toBe(true)
  }
})
it.each(['in', 'out'] as const)(
  'matches only selected lanes at %s and preserves earlier pickups and locks',
  (edge) => {
    const w = { start: 24, end: 48 }
    const initial = writePose(
      pin(emptyTake(120), 'bendR'),
      w,
      { wristL: -27 },
      36,
    )
    const other = setKeys(
      emptyTake(120),
      { tilt: 3, pony: 4, bendR: 45, silk: -16, distance: 250, edge: 90 },
      4,
    )
    const seam = boundary(initial, neighbor(other), edge)!
    const fixed = align(initial, seam, ['tilt', 'bendR', 'silk'])
    expect(seam.available.map((x) => x.key).sort()).toEqual([
      'pony',
      'silk',
      'tilt',
    ])
    expect(fixed.tracks).toBe(initial.tracks)
    expect(at(fixed, 'tilt', seam.frame)).toBe(3)
    expect(at(fixed, 'silk', seam.frame)).toBe(-16)
    expect(fixed.pickups?.[0]).toBe(initial.pickups?.[0])
    for (let i = 0; i < 120; i++)
      for (const k of [...action, ...views, 'edge' as const]) {
        if (
          (k === 'tilt' || k === 'silk') &&
          seam.span.start <= i &&
          i < seam.span.end
        )
          continue
        expect(at(fixed, k, i)).toBe(at(initial, k, i))
      }
    expect(
      boundary(fixed, neighbor(other), 'out')?.available.map((d) => d.key),
    ).not.toContain('bendR')
  },
)
it('protects local edits and ignores other rigs before planning a repair', () => {
  const initial = writePose(
    emptyTake(120),
    { start: 9, end: 22 },
    { tilt: 5 },
    11,
  )
  const other = setKeys(emptyTake(120), { tilt: 3 }, 0)
  expect(boundary(initial, neighbor(other), 'in')!.available).toEqual([])
  expect(
    boundary(initial, neighbor({ ...other, rig: 'different/1' }), 'in'),
  ).toBeUndefined()
  expect(boundary(initial, undefined, 'out')).toBeUndefined()
})
