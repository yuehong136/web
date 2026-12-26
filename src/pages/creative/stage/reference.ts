import type { Clip, Revision, Snapshot } from '@/api/creative-document'
import type { PerformanceTake } from '@/api/creative-performance'
import { isSample, type StageRig } from '@/api/creative-stage'
import type { Library } from '@/pages/creative/timeline'
import { clipTake, hasSourceRange } from '@/pages/creative/stage/curves'

type Item = Snapshot['history'][number]

export function priorPerformances(data: Snapshot, shared: boolean) {
  if (shared) return []
  const { revision } = data
  return data.history.filter(
    (r) =>
      r.id !== revision.id &&
      r.branch_id === revision.branch_id &&
      r.number < revision.number,
  )
}

export function savedPerformance(
  item: Item,
  saved: Revision | undefined,
  current: Clip,
  library: Library,
  live: PerformanceTake,
  cast: readonly StageRig[] = [],
) {
  if (
    !saved ||
    saved.id !== item.id ||
    saved.branch_id !== item.branch_id ||
    saved.number !== item.number
  )
    return
  const old = saved.document.clips.find((c) => c.id === current.id)
  // A recycled placement, different trim or missing motion cannot be
  // certified by its position in the strip or by a matching shot title.
  if (
    !old?.performance ||
    old.shot_id !== current.shot_id ||
    old.frames !== live.frames ||
    old.in_frame !== current.in_frame
  )
    return
  // Another version of the figure is fine as long as it can still be loaded.
  const { rig } = old.performance
  if (rig !== live.rig && !isSample(rig) && !cast.some((c) => c.rig === rig))
    return
  const shot = saved.document.shots.find((s) => s.id === old.shot_id)
  if (!shot) return
  const source = shot.takes.find((t) => t.id === old.take_id)
  const asset = source && library.get(source.asset_id)
  // clipTake may retime a missing source while editing. Comparison must
  // not synthesize a different clock just to make an old take line up.
  if (old.performance.frames !== old.frames && !hasSourceRange(old, asset))
    return
  return clipTake(old, asset)
}
