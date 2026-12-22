import type { Asset, Clip, Cut, Shot, Sound } from '@/api/creative-document'
import { newId } from '@/api/creative'
import {
  clipTake,
  hasSourceRange,
  windowTake,
} from '@/pages/creative/stage/curves'
import { scriptWindow } from './dialogue-clock'

export const FPS = 24
export const MAX_FRAMES = FPS * 60 * 30
export type Library = ReadonlyMap<string, Asset>
export type Segment = {
  clip: Clip
  shot: Shot
  asset?: Asset
  start: number
  end: number
  index: number
}
export type Arrangement = {
  title: string
  note?: string
  scene?: string
  asset?: Asset
  frames?: number
  fit?: Clip['fit']
}
export type SceneEdit = { document: Cut; focus?: string; frame?: number }

export class EditError extends Error {}
export function check(condition: unknown, code: string): asserts condition {
  if (!condition) throw new EditError(code)
}
export function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n))
}
export function timecode(frame: number) {
  const f = Math.max(0, Math.round(frame))
  return [
    Math.floor(f / 86400),
    Math.floor(f / 1440) % 60,
    Math.floor(f / 24) % 60,
    f % 24,
  ]
    .map((n) => String(n).padStart(2, '0'))
    .join(':')
}
export function duration(doc: Cut) {
  return Math.max(
    doc.clips.reduce((t, c) => t + c.frames, 0),
    ...doc.audio.map((a) => a.start + a.frames),
  )
}
export function indexCut(doc: Cut, library: Library) {
  const shots = new Map(doc.shots.map((shot) => [shot.id, shot]))
  const positions = new Map<string, Segment>()
  let start = 0
  const video = doc.clips.map((clip, index) => {
    const shot = shots.get(clip.shot_id)
    check(shot, 'source_missing')
    const asset = library.get(
      shot.takes.find((t) => t.id === clip.take_id)?.asset_id ?? '',
    )
    const end = start + clip.frames
    const item = { clip, index, shot, asset, start, end }
    positions.set(clip.id, item)
    start = end
    return item
  })
  const length = Math.max(start, ...doc.audio.map((a) => a.start + a.frames))
  function at(frame: number): Segment | undefined {
    if (frame < 0 || frame >= start) return
    let lo = 0,
      hi = video.length
    while (lo < hi) {
      const mid = (lo + hi) >>> 1
      if (video[mid].end <= frame) lo = mid + 1
      else hi = mid
    }
    return video[lo]
  }
  return { video, positions, length, at, end: start }
}
export type Timeline = ReturnType<typeof indexCut>

export function patchById<T extends { id: string }>(
  items: T[],
  id: string,
  patch: Partial<T>,
) {
  return items.map((item) =>
    item.id === id ? { ...item, ...patch, id: item.id } : item,
  )
}
export function reorder<T>(items: T[], index: number, to: number) {
  if (index < 0 || to < 0 || to >= items.length || index === to) return items
  const copy = items.slice()
  const [item] = copy.splice(index, 1)
  copy.splice(to, 0, item)
  return copy
}

export function appendShots(
  doc: Cut,
  items: Arrangement[],
  sound = false,
): SceneEdit {
  const start = doc.clips.reduce((n, c) => n + c.frames, 0)
  const shots = doc.shots.slice(),
    clips = doc.clips.slice(),
    audio = doc.audio.slice()
  let frame = start
  let focus: string | undefined
  for (const {
    asset,
    title,
    note = '',
    scene = '',
    frames,
    fit = 'contain',
  } of items) {
    check(asset?.kind !== 'audio', 'invalid_source')
    const max = asset?.kind === 'video' ? asset.properties.frames : MAX_FRAMES
    const take = asset ? { id: newId(), asset_id: asset.id } : undefined
    const shot = {
      id: newId(),
      title: title.trim().slice(0, 120),
      scene,
      note,
      takes: take ? [take] : [],
    }
    check(shot.title, 'title_required')
    const clip: Clip = {
      id: newId(),
      shot_id: shot.id,
      take_id: take?.id ?? null,
      in_frame: 0,
      locked: false,
      fit,
      frames: Math.min(
        max,
        frames ?? (asset?.kind === 'video' ? max : 3 * FPS),
      ),
    }
    focus ??= clip.id
    shots.push(shot)
    clips.push(clip)
    if (sound && asset?.properties.sound)
      audio.push(placeAudio(audio, asset, frame, undefined, clip.frames))
    frame += clip.frames
  }
  return { document: { ...doc, shots, clips, audio }, focus, frame: start }
}

export function placeAudio(
  items: Sound[],
  asset: Asset,
  start: number,
  preferred?: Sound['track'],
  frames = asset.properties.frames,
): Sound {
  check(asset.properties.sound, 'invalid_sound')
  const tracks: Sound['track'][] = preferred ? [preferred] : ['a1', 'a2']
  const track = tracks.find((t) =>
    items.every(
      (a) =>
        a.track !== t ||
        start >= a.start + a.frames ||
        start + frames <= a.start,
    ),
  )
  check(track, 'audio_overlap')
  return {
    id: newId(),
    asset_id: asset.id,
    track,
    frames,
    start,
    in_frame: 0,
    volume: 100,
    locked: false,
  }
}

// A take belongs to a shot, the selected take belongs to one placement.
// Never change the binding of other uses or touch their audio.
export function swapIssue(
  target: Segment,
  asset: Asset,
  from = 0,
  end = asset.properties.frames,
) {
  if (target.clip.locked) return 'placement_locked'
  if (
    asset.kind === 'audio' ||
    from < 0 ||
    !Number.isInteger(from) ||
    !Number.isInteger(end) ||
    (asset.kind === 'image' && from !== 0)
  )
    return 'invalid_source'
  if (
    asset.kind === 'video' &&
    Math.min(end, asset.properties.frames) - from < target.clip.frames
  )
    return 'source_too_short'
  if (asset.id === target.asset?.id && from === target.clip.in_frame)
    return 'same_source'
  return undefined
}

export function substitute(
  doc: Cut,
  target: Segment,
  asset: Asset,
  from = 0,
  end?: number,
): SceneEdit {
  const { clip, shot, start } = target
  const reason = swapIssue(target, asset, from, end)
  if (reason) throw new EditError(reason)
  const existing = shot.takes.find((t) => t.asset_id === asset.id)
  const take = existing ?? { id: newId(), asset_id: asset.id }
  const shots = existing
    ? doc.shots
    : patchById(doc.shots, shot.id, { takes: [...shot.takes, take] })
  const clips = patchById(doc.clips, clip.id, {
    take_id: take.id,
    in_frame: from,
    ...(hasSourceRange(clip, target.asset) && asset.id !== target.asset?.id
      ? { performance: clipTake(clip, target.asset) }
      : {}),
  })
  return { document: { ...doc, shots, clips }, focus: clip.id, frame: start }
}

export function split(
  doc: Cut,
  item: Segment | Sound,
  frame: number,
): SceneEdit {
  const index = frame - item.start
  const id = newId()
  if ('clip' in item) {
    const { clip, asset } = item
    check(index > 0 && index < clip.frames, 'split_inside')
    const source = hasSourceRange(clip, asset)
    const right = {
      ...clip,
      ...scriptWindow(clip, index, clip.frames),
      ...windowTake(
        source ? { ...clip, performance: clipTake(clip, asset) } : clip,
        index,
        clip.frames,
      ),
      id,
      frames: clip.frames - index,
      in_frame: asset?.kind === 'video' ? clip.in_frame + index : 0,
    }
    const clips = doc.clips.slice()
    clips.splice(
      item.index,
      1,
      {
        ...clip,
        ...scriptWindow(clip, 0, index),
        ...(source ? {} : windowTake(clip, 0, index)),
        frames: index,
      },
      right,
    )
    return { document: { ...doc, clips }, focus: id, frame }
  }
  check(index > 0 && index < item.frames, 'split_inside')
  const right = {
    ...item,
    id,
    start: frame,
    frames: item.frames - index,
    in_frame: item.in_frame + index,
  }
  return {
    document: {
      ...doc,
      audio: [...patchById(doc.audio, item.id, { frames: index }), right],
    },
    focus: id,
    frame,
  }
}

export function trim(
  doc: Cut,
  item: Segment | Sound,
  edge: 'in' | 'out' | 'move',
  delta: number,
  library: Library,
): Cut {
  const source = 'clip' in item ? item.clip : item
  const asset = 'clip' in item ? item.asset : library.get(item.asset_id)
  const timed = !!asset && asset.kind !== 'image'
  const limit = timed ? asset.properties.frames : MAX_FRAMES
  const left =
    edge === 'in'
      ? clamp(delta, timed ? -source.in_frame : -item.start, source.frames - 1)
      : 0
  const right =
    edge === 'out'
      ? clamp(delta, 1 - source.frames, limit - source.in_frame - source.frames)
      : 0
  const patch = {
    frames: source.frames + right - left,
    in_frame: timed ? source.in_frame + left : 0,
  }
  if ('clip' in item) {
    const partial = scriptWindow(item.clip, left, source.frames + right)
    check(
      !item.clip.script ||
        partial.script?.lines.length === item.clip.script.lines.length,
      'cue_cut',
    )
    return {
      ...doc,
      clips: patchById(doc.clips, source.id, {
        ...patch,
        ...partial,
        ...(hasSourceRange(item.clip, asset)
          ? {}
          : windowTake(item.clip, left, source.frames + right)),
      }),
    }
  }
  return {
    ...doc,
    audio: patchById(doc.audio, item.id, {
      ...patch,
      start: Math.max(0, item.start + (edge === 'move' ? delta : left)),
    }),
  }
}

export function removeUse(doc: Cut, id: string): Cut {
  const clips = doc.clips.filter((c) => c.id !== id)
  if (clips.length !== doc.clips.length) {
    const used = new Set(clips.map((c) => c.shot_id))
    const removed = doc.clips.find((c) => c.id === id)?.shot_id
    return {
      ...doc,
      clips,
      shots: doc.shots.filter((s) => s.id !== removed || used.has(s.id)),
    }
  }
  if (doc.audio.some((a) => a.id === id))
    return { ...doc, audio: doc.audio.filter((a) => a.id !== id) }
  return {
    ...doc,
    board: {
      ...doc.board,
      layers: doc.board.layers.filter((l) => l.id !== id),
    },
  }
}
