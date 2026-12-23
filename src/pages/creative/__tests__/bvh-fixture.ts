export function sampleBvh() {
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
