import { newId } from '@/api/creative'
import type { Cut } from '@/api/creative-document'
import { check, patchById } from './timeline'

// Trimmed pieces can share a storyboard shot. Fork the description on first
// edit while keeping the selected source, other pieces and all timings intact.
export function describePlacement(
  doc: Cut,
  clipId: string,
  field: 'title' | 'note' | 'scene',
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
