import type { Asset, Cut } from '@/api/creative-document'
import { patchLayer } from './edit-policy'
import {
  check,
  clamp,
  FPS,
  indexCut,
  split,
  substitute,
  type Library,
  type SceneEdit,
} from './timeline'

export const maxTrial = FPS * 12
export type Window = { start: number; end: number; frame: number }
export type Aim = { at: number; x: number; y: number; zoom: number }
export type TargetWindow = Window & {
  target_id: string
  text_id?: string | null
}
export type Copy = { caption?: string | null; picture_id?: string | null }

export function initialWindow(length: number, cursor: number): Window {
  const frame = clamp(cursor, 0, length - 1)
  const start = clamp(
    frame - Math.floor(maxTrial / 2),
    0,
    Math.max(0, length - maxTrial),
  )
  return { start, end: Math.min(length, start + maxTrial), frame }
}

// Edges are boundaries. A keyframe and the viewing cursor address visible pictures.
export function setBoundary(
  range: Window,
  edge: 'start' | 'end',
  value: number,
  length: number,
): Window {
  const start =
    edge === 'start'
      ? clamp(Math.round(value), 0, range.end - 1)
      : Math.max(range.start, Math.min(length, Math.round(value)) - maxTrial)
  const end =
    edge === 'end'
      ? clamp(Math.round(value), start + 1, length)
      : Math.min(range.end, start + maxTrial)
  return { start, end, frame: clamp(range.frame, start, end - 1) }
}

export function defaultMoves({ start, end }: Window): Aim[] {
  const first = { at: start, x: 500, y: 500, zoom: 100 }
  return end - start < 2
    ? [first]
    : [first, { at: end - 1, x: 500, y: 500, zoom: 118 }]
}

export function aimAt(keys: Aim[], frame: number): Aim {
  const i = keys.findIndex((k) => k.at >= frame)
  if (i < 1) return { ...(i < 0 ? keys[keys.length - 1] : keys[0]), at: frame }
  const a = keys[i - 1],
    b = keys[i]
  const t = (1 - Math.cos((Math.PI * (frame - a.at)) / (b.at - a.at))) / 2
  const lerp = (x: number, y: number) => x + (y - x) * t
  return {
    at: frame,
    x: lerp(a.x, b.x),
    y: lerp(a.y, b.y),
    zoom: lerp(a.zoom, b.zoom),
  }
}

export function putKey(keys: Aim[], key: Aim): Aim[] {
  const rest = keys.filter((k) => k.at !== key.at)
  if (rest.length >= 8) return keys
  return [
    ...rest,
    {
      at: key.at,
      x: clamp(Math.round(key.x), 0, 1000),
      y: clamp(Math.round(key.y), 0, 1000),
      zoom: clamp(Math.round(key.zoom), 100, 250),
    },
  ].sort((a, b) => a.at - b.at)
}

export function resizeKeys(keys: Aim[], range: Window): Aim[] {
  if (keys.length < 2) return defaultMoves(range)
  const { start, end } = range,
    first = keys[0].at,
    last = keys[keys.length - 1].at
  const length = end - start
  if (length === 1) return [{ ...keys[0], at: start }]
  // A very short destination cannot keep all interior keys. Resample the
  // path and retain both endpoints instead of overwriting the first frame.
  if (length < keys.length)
    return Array.from({ length }, (_, i) => {
      const aim = aimAt(keys, first + (i * (last - first)) / (length - 1))
      return {
        ...aim,
        at: start + i,
        x: Math.round(aim.x),
        y: Math.round(aim.y),
        zoom: Math.round(aim.zoom),
      }
    })
  let before = start - 1
  return keys.map((key, i) => {
    const ideal = Math.round(
      start + ((key.at - first) / (last - first)) * (length - 1),
    )
    const at = clamp(ideal, before + 1, end - (keys.length - i))
    before = at
    return { ...key, at }
  })
}

// Retain both residuals with correct source in-points. Existing split/substitute
// own the placement and take semantics, including repeated uses of a shot.
export function auditionRange(
  doc: Cut,
  library: Library,
  window: TargetWindow,
  result: Asset,
): SceneEdit {
  let next = doc
  let item = indexCut(next, library).positions.get(window.target_id)
  check(item?.asset, 'source_missing')
  check(!item.clip.locked, 'placement_locked')
  const { start, end } = window
  check(
    Number.isInteger(start) &&
      Number.isInteger(end) &&
      start >= 0 &&
      start < end &&
      end <= item.clip.frames,
    'frame_range',
  )
  const at = item.start + start
  if (end < item.clip.frames)
    next = split(next, item, item.start + end).document
  if (start > 0)
    next = split(next, indexCut(next, library).at(at)!, at).document
  item = indexCut(next, library).at(at)!
  return substitute(next, item, result)
}

// A rendered PNG is only a proof. Adopt the selected image + caption bindings
// into their original layers so typography and cropping stay editable.
export function auditionDesign(
  doc: Cut,
  library: Library,
  target: Pick<TargetWindow, 'target_id' | 'text_id'>,
  copy: Copy,
): SceneEdit {
  let next = doc
  if (copy.picture_id) {
    const image = next.board.layers.find((l) => l.id === target.target_id)
    check(
      image?.kind === 'image' && library.get(copy.picture_id)?.kind === 'image',
      'source_missing',
    )
    check(!image.locked, 'placement_locked')
    next = patchLayer(next, image.id, { asset_id: copy.picture_id })
  }
  if (target.text_id && copy.caption) {
    const text = next.board.layers.find((l) => l.id === target.text_id)
    check(text?.kind === 'text', 'source_missing')
    check(!text.locked, 'placement_locked')
    next = patchLayer(next, text.id, { text: copy.caption })
  }
  check(next !== doc, 'same_source')
  return { document: next, focus: target.target_id }
}
