import { newId } from '@/api/creative'
import type { Asset, Cut, Clip } from '@/api/creative-document'
import type { Suggestion } from '@/api/creative-runs'
import { PIN_LIMIT } from '@/api/creative-script'
import type { Cue, Pin, Role, Script, Look } from '@/api/creative-script'
import { emptyScript, audioSamples, TICK } from './dialogue-clock'
import { bookOf } from './scene-tree'
import { check, patchById, clamp } from './timeline'

export function scriptOf(doc: Cut, clipId: string) {
  const clip = doc.clips.find((c) => c.id === clipId)
  check(clip, 'scene_missing')
  return clip.script ?? emptyScript()
}
export function patchScript(doc: Cut, clipId: string, change: Partial<Script>) {
  return {
    ...doc,
    clips: patchById(doc.clips, clipId, {
      script: { ...scriptOf(doc, clipId), ...change },
    }),
  }
}
export function addVersion(
  doc: Cut,
  roleId: string,
  kind: Role['kind'],
  look: Look,
) {
  const book = bookOf(doc)
  const prior = book.roles.find((role) => role.id === roleId)
  const roles = prior
    ? patchById(book.roles, roleId, { versions: [...prior.versions, look] })
    : [...book.roles, { id: roleId, kind, versions: [look] }]
  return { ...doc, book: { ...book, roles } }
}
// Replacing a version consumes the same slot even at the limit.
export function pinsAtCapacity(clip: Clip, roleId?: string) {
  const pins = clip.script?.pins
  return (
    !!pins &&
    pins.length >= PIN_LIMIT &&
    !pins.some((p) => p.role_id === roleId)
  )
}

export function bind(
  doc: Cut,
  ids: ReadonlySet<string>,
  roleId: string,
  version: string | null,
  exception = '',
): Cut {
  const clips = doc.clips.map((clip) => {
    if (!ids.has(clip.id)) return clip
    check(!clip.locked, 'placement_locked')
    const script = clip.script ?? emptyScript()
    const binding: Pin | undefined = version
      ? { role_id: roleId, version_id: version, exception }
      : undefined
    const pins = script.pins.filter((pin) => pin.role_id !== roleId)
    if (binding) pins.push(binding)
    return { ...clip, script: { ...script, pins } }
  })
  return { ...doc, clips }
}

export function changeLine(doc: Cut, id: string, cue: Cue) {
  const lines = scriptOf(doc, id).lines.filter((c) => c.id !== cue.id)
  return patchScript(doc, id, {
    lines: [...lines, cue].sort((a, b) => a.start - b.start),
  })
}
export function gaps(clip: Clip) {
  const lines = clip.script?.lines ?? []
  const points = [0, ...lines.map((l) => l.end)]
  return points
    .map((start, i) => ({ start, end: lines[i]?.start ?? clip.frames * TICK }))
    .filter((g) => g.end - g.start >= 48)
}
export function createLine(
  clip: Clip,
  frame: number,
  text: string,
  speaker = '',
): Cue {
  const free = gaps(clip)
  const time = frame * TICK
  const gap = free.find((g) => g.start <= time && g.end > time) ?? free[0]
  check(gap, 'cue_space')
  const start = time >= gap.start && time <= gap.end - TICK ? time : gap.start
  return {
    id: newId(),
    speaker,
    text,
    start,
    end: gap.end,
    subtitle: true,
    voice: null,
  }
}

export function attachAudio(line: Cue, asset: Asset, from = 0): Cue {
  const span = audioSamples(asset)
  check(asset.properties.sound && from >= 0 && from < span, 'invalid_sound')
  return {
    ...line,
    voice: {
      asset_id: asset.id,
      in_sample: from,
      samples: Math.min(line.end - line.start, span - from),
      volume: 100,
    },
  }
}

export function resizeCue(
  clip: Clip,
  line: Cue,
  edge: 'start' | 'end' | 'move',
  time: number,
): Cue {
  const lines = clip.script?.lines ?? []
  const i = lines.findIndex((l) => l.id === line.id)
  check(i !== -1, 'cue_missing')
  const lo = lines[i - 1]?.end ?? 0
  const hi = lines[i + 1]?.start ?? clip.frames * TICK
  const length = line.end - line.start
  const next = Math.round(time)
  if (edge === 'move') {
    const start = clamp(next, lo, hi - length)
    return { ...line, start, end: start + length }
  }
  const start = edge === 'start' ? clamp(next, lo, line.end - 48) : line.start
  const end = edge === 'end' ? clamp(next, line.start + 48, hi) : line.end
  const voice = line.voice
  return {
    ...line,
    start,
    end,
    voice: voice
      ? { ...voice, samples: Math.min(end - start, voice.samples) }
      : null,
  }
}

export function applySuggestion(doc: Cut, source: Cut, idea: Suggestion) {
  const clip = doc.clips.find((c) => c.id === idea.clip_id)
  const original = source.clips.find((c) => c.id === idea.clip_id)
  check(
    clip && original && clip.frames === original.frames && !clip.locked,
    'revision_changed',
  )
  if (!idea.cue_id) {
    check(
      !clip.script?.lines.length && !original.script?.lines.length,
      'revision_changed',
    )
    return changeLine(doc, clip.id, createLine(clip, 0, idea.text))
  }
  const saved = original.script?.lines.find((l) => l.id === idea.cue_id)
  const current = clip.script?.lines.find((l) => l.id === idea.cue_id)
  check(
    saved && current && JSON.stringify(current) === JSON.stringify(saved),
    'revision_changed',
  )
  // A rewritten sentence has no recording until the editor attaches a matching take.
  return changeLine(doc, clip.id, { ...current, text: idea.text, voice: null })
}

export function acceptVoice(
  doc: Cut,
  source: Cut,
  clipId: string,
  cueId: string,
  asset: Asset,
) {
  const saved = scriptOf(source, clipId).lines.find((l) => l.id === cueId)
  const line = scriptOf(doc, clipId).lines.find((l) => l.id === cueId)
  check(
    saved && line && saved.text === line.text && saved.speaker === line.speaker,
    'revision_changed',
  )
  return changeLine(doc, clipId, attachAudio(line, asset))
}

// Trimmed pieces can share a storyboard shot. Fork the description on first
// edit while keeping the selected source, other pieces and all timings intact.
export function describePlacement(
  doc: Cut,
  clipId: string,
  field: 'title' | 'note',
  value: string,
): Cut {
  const clip = doc.clips.find((c) => c.id === clipId)
  const shot = doc.shots.find((s) => s.id === clip?.shot_id)
  check(clip && shot, 'scene_missing')
  check(!clip.locked, 'placement_locked')
  if (shot[field] === value) return doc
  if (!doc.clips.some((c) => c.id !== clip.id && c.shot_id === shot.id))
    return { ...doc, shots: patchById(doc.shots, shot.id, { [field]: value }) }
  const id = newId()
  const takes = shot.takes.map((t) => ({ ...t, id: newId() }))
  const selected = shot.takes.findIndex((t) => t.id === clip.take_id)
  return {
    ...doc,
    shots: [...doc.shots, { ...shot, id, takes, [field]: value }],
    clips: patchById(doc.clips, clip.id, {
      shot_id: id,
      take_id: takes[selected]?.id ?? null,
    }),
  }
}
