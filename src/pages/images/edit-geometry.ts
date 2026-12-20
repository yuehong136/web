import {
  GRID,
  type EditMark,
  type EditPoint,
  type EditTask,
  type EditItem,
} from '@/api/image-edits'

export const editNs = 'studio.images.work.edits.'
export const tools = ['pin', 'box', 'arrow', 'brush', 'erase'] as const
export type Tool = EditMark['kind']
export function supportsTool(mode: EditTask['mode'], tool: Tool) {
  return mode === 'guide'
    ? tool !== 'erase'
    : tool !== 'arrow' && tool !== 'pin'
}
export function blankTask(version_id: string): EditTask {
  const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('')
  return { id, version_id, mode: 'guide', feather_px: 0, marks: [], prompt: '' }
}
export function editable(item?: EditItem) {
  return (
    !item || !['ready', 'accepted', 'running', 'waiting'].includes(item.state)
  )
}
export function needsNote(task: EditTask) {
  const ink = task.marks.filter((mark) => mark.kind !== 'erase')
  if (!ink.length && task.mode === 'strict') return 'missingArea'
  if (
    !task.prompt.trim() &&
    (!ink.length || ink.some((mark) => !mark.note.trim()))
  )
    return 'missingNote'
  return undefined
}

export function clamp(n: number) {
  return Math.min(GRID, Math.max(0, Math.round(n)))
}
export function position(
  bounds: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>,
  x: number,
  y: number,
): EditPoint {
  return {
    x: clamp(((x - bounds.left) * GRID) / bounds.width),
    y: clamp(((y - bounds.top) * GRID) / bounds.height),
  }
}
// Retain endpoints, including the latest pointer sample, if a long stroke
// reaches the wire limit. Pointer frequency varies widely between devices.
export function extendPath(
  points: EditPoint[],
  tip: EditPoint,
  available = 256,
) {
  const limit = Math.min(available, 256)
  if (limit < 1) return []
  if (limit === 1) return [tip]
  const last = points[points.length - 1]
  if (last && Math.hypot(last.x - tip.x, last.y - tip.y) < 3) return points
  return [
    ...(points.length >= limit
      ? points.filter((_, index) => index % 2 === 0)
      : points),
    tip,
  ]
}
export function shape(
  kind: Tool,
  points: EditPoint[],
  width: number,
): EditMark | undefined {
  if (!points.length) return
  const a = points[0],
    b = points[points.length - 1]
  if (kind === 'box') {
    if (a.x === b.x || a.y === b.y) return
    points = [
      { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y) },
      { x: Math.max(a.x, b.x), y: Math.max(a.y, b.y) },
    ]
  } else if (kind === 'arrow') {
    if (a.x === b.x && a.y === b.y) return
    points = [a, b]
  } else if (kind === 'pin') points = [b]
  return { kind, points, width, note: '' }
}
export function moveMark(mark: EditMark, dx: number, dy: number): EditMark {
  const xs = mark.points.map((p) => p.x),
    ys = mark.points.map((p) => p.y)
  const shift = (v: number[], d: number) =>
    Math.max(-Math.min(...v), Math.min(d, GRID - Math.max(...v)))
  const x = shift(xs, dx),
    y = shift(ys, dy)
  return x || y
    ? { ...mark, points: mark.points.map((p) => ({ x: p.x + x, y: p.y + y })) }
    : mark
}
export function removeMark(task: EditTask, index: number) {
  return task.marks.filter((_, i) => i !== index)
}
export function remainingPoints(tasks: EditTask[]) {
  return (
    4096 -
    tasks.reduce(
      (n, t) => n + t.marks.reduce((m, p) => m + p.points.length, 0),
      0,
    )
  )
}
