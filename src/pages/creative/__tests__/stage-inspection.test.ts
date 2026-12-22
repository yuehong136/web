// @vitest-environment node
import { PerspectiveCamera, Vector3 } from 'three'
import { expect, it } from 'vitest'
import { at, emptyTake } from '@/pages/creative/stage/curves'
import {
  comparisonLayout,
  follow,
  inspectCamera,
  inspectionRegions,
  pickupAt,
  underlying,
} from '@/pages/creative/stage/inspection'
import { writePose } from '@/pages/creative/stage/pickup'

it('covers odd portrait and landscape viewports without a gap, with the original above or left', () => {
  expect(inspectionRegions(390, 605)).toEqual({
    before: [0, 302, 390, 303],
    after: [0, 0, 390, 302],
  })
  expect(inspectionRegions(763, 520)).toEqual({
    before: [0, 0, 382, 520],
    after: [382, 0, 381, 520],
  })
})
it('opens a complete gate for camera changes and leaves aligned performances on a wipe', () => {
  expect(comparisonLayout(['distance'], true)).toBe(true)
  expect(comparisonLayout(['gripL', 'lens'], true)).toBe(true)
  expect(comparisonLayout(['gripL', 'edge'], true)).toBe(false)
  expect(comparisonLayout(['bank'], 'detail')).toBe(false)
  expect(comparisonLayout(['distance'], 'wipe')).toBe(false)
  expect(comparisonLayout(['gripL'], 'full')).toBe(true)
})
it.each([16 / 9, 1, 9 / 16])(
  'keeps each %s gate when stacking or tiling both shots',
  (aspect) => {
    for (const stacked of [true, false]) {
      const width = Math.round(720 * aspect * (stacked ? 1 : 2))
      const height = stacked ? 1440 : 720
      const { before, after } = inspectionRegions(width, height)
      for (const [, , w, h] of [before, after])
        expect(w / h).toBeCloseTo(aspect, 3)
      expect(before[1] > 0).toBe(stacked)
    }
  },
)
const seventh = { start: 24, end: 48 }
const base = emptyTake(120)
const first = writePose(base, seventh, { rollL: 62, wristL: 4 }, 36)
const both = writePose(first, { start: 29, end: 57 }, { bendR: 85 }, 34)
it('selects the tracked span and its peak after adoption, even with an overlapping independent pickup', () => {
  const picked = pickupAt(both, 0, null, 'rollL')!
  expect(picked.span).toEqual(seventh)
  expect(picked.peak).toBe(36)
  expect(follow(picked.keys, 'Head')).toBe('LeftHand')
  expect(pickupAt(both, 36, null, 'bendR')?.peak).toBe(34)
  expect(pickupAt(both, 36, seventh, 'bendR')?.peak).toBe(36)
  expect(pickupAt(base, 36, null, 'rollL')).toBeUndefined()
  expect(follow(['kneeR'], 'LeftHand')).toBe('RightFoot')
  expect(follow(['power'], 'Head')).toBe('Head')
})
it('reads the base under a pinned pickup without unlocking or deleting other work', () => {
  const saved = { ...both, pins: ['rollL' as const] }
  const text = JSON.stringify(saved)
  const ref = underlying(saved, seventh)!
  expect(at(ref, 'rollL', 36)).toEqual(at(base, 'rollL', 36))
  expect(at(ref, 'bendR', 34)).toBe(85)
  expect(at(saved, 'rollL', 36)).toBe(62)
  expect(ref.pins).toEqual(saved.pins)
  expect(JSON.stringify(saved)).toBe(text)
  expect(underlying(saved, { start: 25, end: 48 })).toBeUndefined()
})
it.each([0.34, 1.2])(
  'centres two moving joints at the same scale without changing the shot at aspect %s',
  (aspect) => {
    const original = new PerspectiveCamera(35, 1.77)
    original.position.set(-0.7, 1.2, 3.1)
    original.lookAt(0, 1, 0)
    original.updateMatrixWorld()
    const shot = original.toJSON()
    const camera = new PerspectiveCamera()
    function height(center: Vector3, zoom: number) {
      inspectCamera(camera, original.quaternion, center, aspect, zoom)
      expect(center.clone().project(camera).x).toBeCloseTo(0, 6)
      expect(center.clone().project(camera).y).toBeCloseTo(0, 6)
      return center
        .clone()
        .add(new Vector3(0, 0.03, 0).applyQuaternion(original.quaternion))
        .project(camera).y
    }
    const a = height(new Vector3(-1, 1, 1), 1)
    expect(height(new Vector3(0, 2, 2), 1)).toBeCloseTo(a, 6)
    expect(height(new Vector3(0, 2, 2), 2)).toBeCloseTo(a * 2, 6)
    expect(original.toJSON()).toEqual(shot)
  },
)
