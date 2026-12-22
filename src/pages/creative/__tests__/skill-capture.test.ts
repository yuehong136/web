import { it, expect } from 'vitest'
import type { Asset } from '@/api/creative-document'
import type { CapturedMove } from '@/api/creative-experience'
import { inputPlate } from '../skill-capture'
import { createShoot } from '../shoot-store'
import type { Subject } from '../direction'

const plate = {
  id: 'base',
  kind: 'video',
  digest: 'trusted',
  properties: { frames: 44 },
} as Asset
const shot = {
  id: 'take',
  number: 2,
  name: '岚',
  clip: { id: 'take', frames: 8, in_frame: 10, fit: 'contain', locked: true },
  asset: { id: 'take' },
  start: 22,
  length: 8,
  locked: true,
  size: [720, 1280],
} as Subject
const result = {
  frames: 32,
  offset: 10,
  used: 8,
  plate: {
    asset_id: plate.id,
    digest: plate.digest,
    fit: 'cover',
    format: 'wide',
    in_frame: 12,
  },
} as CapturedMove

it('isolates the entire input strip and keeps unsaved keys on the trimmed adopted take', () => {
  const store = createShoot(shot, 23, [])
  store.getState().aim({ at: 1, x: 597, y: 350, zoom: 134 })
  const before = store.getState()
  const original = inputPlate(shot, result, plate, [1280, 720])
  expect(original?.clip).toMatchObject({
    fit: 'cover',
    locked: false,
    frames: 32,
    in_frame: 12,
  })
  expect(original?.asset).toBe(plate)
  const replay = createShoot(original!, 0, [])
  expect(replay.getState().range).toEqual({ start: 0, end: 32, frame: 0 })
  replay.getState().seek(23)
  replay.getState().edge('start', 12)
  expect(replay.getState().range).toEqual({ start: 12, end: 32, frame: 23 })
  expect(store.getState()).toBe(before)
  expect(before.source.clip).toMatchObject({
    frames: 8,
    in_frame: 10,
    fit: 'contain',
    locked: true,
  })
  expect(before.keys.find((k) => k.at === 1)?.zoom).toBe(134)
})

it('never substitutes the finished take, a changed source or truncated video as a plate', () => {
  for (const v of [
    undefined,
    { ...plate, id: 'take' },
    { ...plate, digest: 'another' },
    { ...plate, kind: 'audio' as const },
    { ...plate, kind: 'image' as const },
    { ...plate, properties: { ...plate.properties, frames: 43 } },
  ])
    expect(inputPlate(shot, result, v, [1280, 720])).toBeUndefined()
})
