// @vitest-environment node
import { expect, it } from 'vitest'
import { openMotion, measureMotion } from '@/pages/creative/stage/bvh'

function example() {
  const lines = ['HIERARCHY']
  let count = 0
  function add(name: string, offset: number[], children?: () => void) {
    const root = count++ === 0
    lines.push(
      (root ? 'ROOT ' : 'JOINT ') + 'mixamorig:' + name,
      '{',
      'OFFSET ' + offset.join(' '),
      'CHANNELS ' +
        (root ? '6 Xposition Yposition Zposition ' : '3 ') +
        'Zrotation Yrotation Xrotation',
    )
    if (children) children()
    else lines.push('End Site', '{', 'OFFSET 0 0 0', '}')
    lines.push('}')
  }
  add('Hips', [0, 0, 0], () => {
    add('Neck', [0, 45, 0], () => add('Head', [0, 14, 0]))
    for (const d of [1, -1]) {
      const s = d === 1 ? 'Left' : 'Right'
      add(s + 'Arm', [19 * d, 42, 0], () =>
        add(s + 'ForeArm', [0, -28, 0], () => add(s + 'Hand', [0, -26, 2])),
      )
      add(s + 'UpLeg', [10 * d, -5, 0], () =>
        add(s + 'Leg', [0, -42, 0], () =>
          add(s + 'Foot', [0, -42, 0], () => add(s + 'ToeBase', [0, -4, 13])),
        ),
      )
    }
  })
  lines.push('MOTION', 'Frames: 3', 'Frame Time: 0.05')
  for (const f of [0, 1, 2]) {
    const row = Array(count * 3 + 3).fill(0)
    row[1] = 97
    row[2] = f * 20
    row[14] = -45 * f
    lines.push(row.join(' '))
  }
  return lines.join('\n')
}
it('maps Mixamo aliases, reads real FK, rescales limbs and emits numbers only', () => {
  const file = openMotion(example())
  expect(file.mapping).toEqual(Array.from({ length: 17 }, (_, i) => i))
  const sample = measureMotion(file, file.mapping, 'Y')
  expect(sample.samples).toHaveLength(3)
  expect(sample.samples.map((row) => row[2])).toEqual([0, 200, 400])
  expect(sample.samples[2][14] - sample.samples[0][14]).toBe(680)
  expect(JSON.stringify(sample)).not.toContain('mixamorig')
  expect(file.normalized).not.toContain('mixamorig')
  expect(() => measureMotion(file, Array(17).fill(0), 'Y')).toThrow()
})
it('clips at original source keys, rebases travel, and rejects invalid intervals', () => {
  const file = openMotion(example())
  const full = measureMotion(file, file.mapping, 'Y').samples
  const segment = measureMotion(file, file.mapping, 'Y', 1, 2)
  expect(segment.samples.map((row) => row[2])).toEqual([0, 200])
  expect(segment.samples[0][14]).toBe(full[1][14] - 200)
  expect(segment.samples[1][14]).toBe(full[2][14] - 200)
  for (const [start, end] of [
    [1, 1],
    [2, 0],
    [-1, 2],
    [0, 3],
    [1.1, 2],
    [NaN, 2],
  ])
    expect(() => measureMotion(file, file.mapping, 'Y', start, end)).toThrow()
})
it('rejects malformed hierarchies, pathological clocks, non-finite and surplus samples', () => {
  const src = example()
  for (const bad of [
    src.replace('Frames: 3', 'Frames: 2147483647'),
    src.replace('Frame Time: 0.05', 'Frame Time: 0'),
    src.replace('97', 'Infinity'),
    src.replace('Zrotation', 'Zscale'),
    src.replace('JOINT', 'ROOT'),
    src.replace('{', '{{'),
    src.slice(0, -2),
    src + '\n0 0 0',
    src.replace('End Site', 'JOINT '),
    src.replace('Xrotation', 'Zrotation'),
  ])
    expect(() => openMotion(bad)).toThrow()
})
