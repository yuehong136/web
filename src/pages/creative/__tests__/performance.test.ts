import { expect, it } from 'vitest'
import { newId } from '@/api/creative'
import type { Cut } from '@/api/creative-document'
import { cutSchema } from '@/api/creative-document'
import {
  controls,
  channels,
  motionSchema,
  performanceSchema,
} from '@/api/creative-performance'
import {
  at,
  emptyTake,
  evaluate,
  fitTake,
  moveKey,
  omitPickup,
  effectiveKeys,
  windowTake,
  overlay,
  pin,
  removeKeys,
  setKeys,
} from '@/pages/creative/stage/curves'
import { indexCut, split, trim } from '@/pages/creative/timeline'
import { validateEdit } from '@/pages/creative/edit-policy'

const take = setKeys(
  setKeys(emptyTake(72), { bendL: 10, turn: 0 }, 0, 'linear'),
  { bendL: 79, turn: 65 },
  69,
)
const shot = newId(),
  clip = newId()
const doc: Cut = {
  schema_version: 'studio/1',
  format: 'wide',
  board: { format: 'wide', color: '#141718', layers: [] },
  shots: [{ id: shot, title: '1', scene: '', note: '', takes: [] }],
  clips: [
    {
      id: clip,
      in_frame: 0,
      take_id: null,
      frames: 72,
      fit: 'contain',
      shot_id: shot,
      performance: take,
      locked: false,
    },
  ],
  audio: [],
}
it('round trips strict per-placement curves and rejects unaddressable channels', () => {
  expect(cutSchema.parse(doc)).toEqual(doc)
  expect(channels.length).toBe(50)
  expect(channels).toEqual(expect.arrayContaining(['orbX', 'orbZ']))
  expect(performanceSchema.parse({ ...take, rig: 'nova/2' }).rig).toBe('nova/2')
  for (const patch of [
    { rig: '../lan/2' },
    { rig: 'lan/0' },
    { pins: ['turn', 'turn'] },
    { pins: ['run'] },
    { bind: { Hips: { x: 31, y: 0, z: 0, influence: 0 } } },
    { tracks: { run: take.tracks.turn } },
    { tracks: { orbZ: [{ frame: 0, value: 46, ease: 'hold' }] } },
    { frames: 69 },
    { tracks: { turn: [...take.tracks.turn!, ...take.tracks.turn!] } },
    { tracks: { turn: [{ frame: 0, value: -181, ease: 'hold' }] } },
  ]) {
    expect(performanceSchema.safeParse({ ...take, ...patch }).success).toBe(
      false,
    )
  }
  for (const k of channels)
    expect(evaluate(emptyTake(72), 23)[k]).toBe(controls[k][2])
})
it('separates continuous evaluation, integer key editing and protection', () => {
  expect(at(take, 'bendL', 25.5)).toBe(35.5)
  const hold = setKeys(take, { bendL: 5 }, 0, 'hold')
  expect(at(hold, 'bendL', 68)).toBe(5)
  expect(at(hold, 'bendL', 71)).toBe(79)
  const moved = moveKey(hold, 'bendL', 69, 10)
  expect(moveKey(moved, 'bendL', 10, 0)).toBe(moved)
  expect(at(moved, 'bendL', 10)).toBe(79)
  const locked = pin(take, 'bendL')
  expect(setKeys(locked, { bendL: 0 }, 19)).toEqual(locked)
  expect(removeKeys(locked, 'bendL')).toBe(locked)
  expect(removeKeys(take, 'bendL').tracks.bendL).toBeUndefined()
  const patch = {
    scope: 'action' as const,
    note: 'test',
    tracks: { bendL: hold.tracks.bendL! },
  }
  expect(overlay(locked, patch)).toBeNull()
  expect(overlay(take, patch)?.tracks).toEqual(hold.tracks)
  expect(
    motionSchema.safeParse({
      scope: 'camera',
      base: '0'.repeat(64),
      patch: { ...patch, scope: 'camera' },
    }).success,
  ).toBe(false)
  expect(
    motionSchema.safeParse({ scope: 'action', base: '0'.repeat(64), patch })
      .success,
  ).toBe(true)
})
it('windows both sides of splits, extends end holds, and locks the entire binding', () => {
  const line = indexCut(doc, new Map()).video[0]
  const { document } = split(doc, line, 29)
  const [a, b] = document.clips.map((c) => c.performance!)
  expect(a.frames).toBe(29)
  expect(b.frames).toBe(43)
  expect(at(a, 'bendL', 28)).toBe(38)
  expect(at(b, 'bendL', 0)).toBe(39)
  expect(at(b, 'bendL', 41)).toBe(79)
  expect(trim(doc, line, 'in', 29, new Map()).clips[0].performance).toEqual(b)
  const ext = trim(doc, line, 'out', 10, new Map()).clips[0].performance!
  expect(at(ext, 'bendL', 79)).toBe(79)
  expect(fitTake(take, 1).tracks.turn).toHaveLength(1)
  const locked = { ...doc, clips: [{ ...doc.clips[0], locked: true }] }
  expect(() =>
    validateEdit(
      locked,
      {
        ...locked,
        clips: [{ ...locked.clips[0], performance: pin(take, 'turn') }],
      },
      new Map(),
    ),
  ).toThrow()
})

it('overlays only the selected lanes and frames without resampling the underlying motion', () => {
  const window = { start: 24, end: 48 }
  const patch = {
    scope: 'action' as const,
    note: 'cue',
    window,
    tracks: { bendL: [{ frame: 36, value: 101, ease: 'smooth' as const }] },
  }
  const draft = overlay(take, patch)!
  expect(draft.tracks).toEqual(take.tracks)
  for (let f = 0; f < 72; f++) {
    expect(at(draft, 'turn', f)).toBe(at(take, 'turn', f))
    expect(at(draft, 'bendL', f)).toBe(
      f >= 24 && f < 48 ? 101 : at(take, 'bendL', f),
    )
  }
  expect(effectiveKeys(draft, 'bendL').map((k) => k.frame)).toEqual([0, 36, 69])
  expect(moveKey(draft, 'bendL', 36, 11)).toBe(draft)
  const edited = setKeys(moveKey(draft, 'bendL', 36, 31), { bendL: 89 }, 35)
  expect(edited.pickups?.[0].tracks.bendL?.map((k) => k.frame)).toEqual([
    31, 35,
  ])
  expect(edited.tracks).toEqual(take.tracks)
  expect(omitPickup(edited, window)).toEqual(take)
  expect(removeKeys(draft, 'bendL', 36)).toEqual(take)
  expect(
    overlay(draft, { ...patch, window: { start: 23, end: 37 } }),
  ).toBeNull()
  expect(
    overlay(draft, { ...patch, window: { start: 20, end: 35 } }),
  ).toBeNull()
  const part = windowTake(
    { ...doc.clips[0], performance: draft },
    32,
    72,
  ).performance!
  expect(part.pickups?.[0]).toMatchObject({ start: 0, end: 16 })
  expect(at(part, 'bendL', 0)).toBe(101)
  expect(performanceSchema.safeParse(fitTake(draft, 36)).success).toBe(true)
  expect(
    motionSchema.safeParse({
      scope: 'action',
      base: 'a'.repeat(64),
      window,
      channels: ['bendR'],
      patch,
    }).success,
  ).toBe(false)
})
