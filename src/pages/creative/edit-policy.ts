import type { Cut, Layer } from '@/api/creative-document'
import { keyCount } from '@/pages/creative/stage/curves'
import { newId } from '@/api/creative'
import { validateScript } from './script-policy'
import {
  check,
  indexCut,
  MAX_FRAMES,
  patchById,
  type Library,
  type SceneEdit,
} from './timeline'

export function newLayer(
  kind: Layer['kind'],
  patch: Partial<Layer> = {},
): Layer {
  return {
    id: newId(),
    kind,
    asset_id: null,
    text: '',
    font: '',
    color: '#ffffff',
    size: 58,
    x: 0,
    y: 0,
    width: 1000,
    height: 1000,
    fit: 'cover',
    visible: true,
    locked: false,
    opacity: 100,
    points: [],
    ...patch,
  }
}
export function addLayer(doc: Cut, layer: Layer): SceneEdit {
  return {
    document: {
      ...doc,
      board: { ...doc.board, layers: [...doc.board.layers, layer] },
    },
    focus: layer.id,
  }
}
export function patchLayer(doc: Cut, id: string, patch: Partial<Layer>): Cut {
  return {
    ...doc,
    board: { ...doc.board, layers: patchById(doc.board.layers, id, patch) },
  }
}

function unchanged<T extends { locked: boolean }>(old: T, next: T | undefined) {
  return (
    old === next ||
    (!!next &&
      Object.keys({ ...old, ...next }).every(
        (key) =>
          key === 'locked' ||
          JSON.stringify(old[key as keyof T]) ===
            JSON.stringify(next[key as keyof T]),
      ))
  )
}

// Give immediate feedback even offline. The service independently resolves
// every take and ripple position, and remains authoritative at adoption.
export function validateEdit(previous: Cut, doc: Cut, assets: Library) {
  check(
    doc.clips.length <= 2048 &&
      doc.shots.length <= 2048 &&
      doc.board.layers.length <= 48 &&
      doc.audio.length <= 512,
    'object_limit',
  )
  check(
    doc.shots.every(
      (s) =>
        s.takes.length <= 32 &&
        s.title.trim().length > 0 &&
        s.title.length <= 120,
    ),
    'invalid_shot',
  )
  validateScript(previous, doc, assets)
  const timeline = indexCut(doc, assets)
  check(timeline.length <= MAX_FRAMES, 'sequence_limit')
  let keys = 0
  for (const { asset, clip } of timeline.video) {
    if (clip.performance) {
      keys += keyCount(clip.performance)
      check(keys <= 16000, 'object_limit')
    }
    check(!clip.take_id || (asset && asset.kind !== 'audio'), 'source_missing')
    check(
      Number.isInteger(clip.frames) && clip.frames > 0 && clip.in_frame >= 0,
      'invalid_duration',
    )
    if (asset?.kind === 'video')
      check(
        clip.in_frame + clip.frames <= asset.properties.frames,
        'source_too_short',
      )
    else check(clip.in_frame === 0, 'invalid_duration')
  }
  const audio = new Map(doc.audio.map((a) => [a.id, a]))
  const ends = { a1: 0, a2: 0 }
  for (const a of doc.audio.toSorted((a, b) => a.start - b.start)) {
    const asset = assets.get(a.asset_id)
    check(
      asset?.properties.sound &&
        a.in_frame >= 0 &&
        a.frames > 0 &&
        a.in_frame + a.frames <= asset.properties.frames,
      'invalid_sound',
    )
    check(a.start >= ends[a.track], 'audio_overlap')
    ends[a.track] = a.start + a.frames
  }
  for (const a of previous.audio)
    if (a.locked) check(unchanged(a, audio.get(a.id)), 'placement_locked')
  if (previous.clips.some((c) => c.locked)) {
    for (const item of indexCut(previous, assets).video) {
      if (!item.clip.locked) continue
      const next = timeline.positions.get(item.clip.id)
      check(
        previous.format === doc.format &&
          next &&
          unchanged(item.clip, next.clip) &&
          item.start === next.start &&
          item.asset?.id === next.asset?.id &&
          (item.clip.take_id || item.shot.title === next.shot.title),
        'placement_locked',
      )
    }
  }
  for (const layer of doc.board.layers) {
    if (layer.kind === 'text')
      check(
        layer.font && layer.text.trim() && layer.text.split('\n').length <= 11,
        'invalid_caption',
      )
    if (layer.kind === 'image')
      check(
        layer.asset_id && assets.get(layer.asset_id)?.kind === 'image',
        'source_missing',
      )
  }
  previous.board.layers.forEach((old, i) => {
    if (old.locked)
      check(
        previous.board.format === doc.board.format &&
          unchanged(old, doc.board.layers[i]),
        'placement_locked',
      )
  })
}

export function visibleRange(
  total: number,
  from: number,
  to: number,
  buffer: number,
) {
  return {
    from: Math.min(total, Math.max(0, from - buffer)),
    to: Math.min(total, Math.max(0, to + buffer)),
  }
}
