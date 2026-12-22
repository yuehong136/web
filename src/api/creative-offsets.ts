import type { SkillCamera } from '@/api/creative-recipes'

// A fixed hold describes two identical poses. Count both boundary frames.
// Distribute the remaining frames over the authored motion without intermediate rounding.
// See frame_offsets() in the standalone Studio adapter shared by the API.
export function cameraOffsets({ points, hold }: SkillCamera, span: number) {
  if (!hold) return points.map((p) => Math.round((p.at * span) / 10000))
  if (hold.frames > span) return
  const lead = hold.edge === 'start'
  const anchor = points[lead ? 1 : points.length - 2].at
  const reserved = hold.frames - 1
  const travel = span - reserved
  return points.map(({ at }, i) => {
    if (!i) return 0
    if (i === points.length - 1) return span
    return lead
      ? reserved + Math.round(((at - anchor) * travel) / (10000 - anchor))
      : Math.round((at * travel) / anchor)
  })
}

export function mappedFrames(recipe: SkillCamera, frames: number) {
  const row = cameraOffsets(recipe, frames - 1)
  return row && new Set(row).size === row.length ? row : null
}

// Match the complete map in the portable kit. Every length must be accounted for,
// including null rows. Comparing canonical text also catches duplicate JSON keys.
export function cameraFrameMap(recipe: SkillCamera) {
  const lines = Array.from({ length: 287 }, (_, i) => {
    const n = i + 2
    return '"' + n + '":' + JSON.stringify(mappedFrames(recipe, n))
  })
  return '{\n' + lines.join(',\n') + '\n}\n'
}
