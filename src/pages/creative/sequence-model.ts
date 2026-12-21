import type { Appearance, ContinuityIndex } from '@/api/creative-continuity'
import type { Cut } from '@/api/creative-document'
import type {
  DirectorField,
  MissionScope,
  Mission,
} from '@/api/creative-missions'
import type { Role as Look } from '@/api/creative-script'
import type { Label } from './common'
import type { Role, Row } from './director-model'
import { roleOf } from './director-model'

export const sceneLimit = 18
export const arcLimit = 36
export const arcSamples = 8
export const frameReviewLimit = 3
export type Pace = NonNullable<MissionScope['arc']>['pace']
export type Pin = { role: Look; use: Appearance }
const blockers = {
  locked: 'placement_locked',
  full: 'take_limit',
  slate: 'sqSlate',
  duration: 'sqDuration',
} as const
export function sceneIndex(doc: Cut, index: ContinuityIndex, rows: Row[]) {
  const media = new Map(rows.map((r) => [r.id, r]))
  const shots = new Map(doc.shots.map((shot) => [shot.id, shot]))
  const names = new Map(
    doc.book?.episodes.flatMap((episode) =>
      episode.scenes.map(
        (s) => [s.id, { title: s.title, episode: episode.title }] as const,
      ),
    ),
  )
  const pins = doc.clips.map((): Pin[] => [])
  const cast = index.threads.map((t, i) => {
    const role = doc.book!.roles[i]
    const latest = role.versions[role.versions.length - 1]
    const uses = new Map(t.uses.map((u) => [u.index, u]))
    for (const use of t.uses) pins[use.index].push({ role, use })
    return {
      role,
      latest,
      uses,
      stale: t.uses.filter((t) => t.status === 'stale').length,
    }
  })
  const seats = new Map<string, number>()
  const scenes = index.groups.map((g, i) => {
    const first = doc.clips[g.index]
    const scene = g.scripted ? names.get(g.id) : null
    const title = scene?.title || shots.get(first.shot_id)?.scene.trim() || ''
    let start = g.start
    return {
      ...g,
      no: i,
      title,
      episode: scene?.episode,
      clips: doc.clips.slice(g.index, g.stop).map((clip, j) => {
        const at = g.index + j
        const row = media.get(clip.id)
        const block = index.blocks[at]
        const issue: Label | undefined = block
          ? blockers[block]
          : !row
            ? 'mission_unavailable'
            : pins[at].some((p) => p.use.status === 'stale')
              ? 'continuity_stale'
              : undefined
        const item = {
          clip,
          row,
          issue,
          index: at,
          scene: i,
          pins: pins[at],
          start,
          title: shots.get(clip.shot_id)!.title,
        }
        seats.set(clip.id, i)
        start += clip.frames
        return item
      }),
    }
  })
  return {
    scenes,
    cast,
    seats,
    items: scenes.flatMap((s) => s.clips),
    stale: cast.reduce((n, c) => n + c.stale, 0),
  }
}
export type Atlas = ReturnType<typeof sceneIndex>
export type Seat = Atlas['items'][number]
export type Cast = Atlas['cast'][number]
export type Scene = Atlas['scenes'][number]
export const selectedScenes = (scope: MissionScope, map: Atlas) =>
  new Set(
    [...scope.targets, ...scope.references].map((id) => map.seats.get(id)),
  )
export function withSamples(
  scope: MissionScope,
  samples: string[],
): MissionScope {
  const fields: DirectorField[] = scope.fields.filter((f) => f !== 'frames')
  if (samples.length) fields.push('frames')
  return {
    ...scope,
    previous_id: null,
    fields,
    arc: { ...scope.arc!, samples },
  }
}
export function choose(
  scope: MissionScope,
  map: Atlas,
  items: Seat[],
  role: Role,
) {
  const ids = new Set(items.map((c) => c.clip.id))
  const targets = scope.targets.filter((k) => !ids.has(k)),
    references = scope.references.filter((k) => !ids.has(k))
  for (const item of items) {
    if ((role === 'edit' && item.issue) || (role === 'reference' && !item.row))
      return
    if (role === 'edit') targets.push(item.clip.id)
    if (role === 'reference') references.push(item.clip.id)
  }
  if (targets.length > arcLimit || references.length > 12) return
  const updated = { ...scope, targets, references }
  if (selectedScenes(updated, map).size > sceneLimit) return
  return withSamples(
    updated,
    scope.arc!.samples.filter(
      (id) => targets.includes(id) || references.includes(id),
    ),
  )
}
export function fillRange(
  scope: MissionScope,
  map: Atlas,
  start: number,
  limit = sceneLimit,
  previous?: string,
  after = -1,
) {
  const references = previous ? [previous] : []
  const targets: string[] = []
  const budget = limit - references.length
  let included = 0
  for (const scene of map.scenes.slice(start)) {
    const seats = scene.clips.filter((c) => !c.issue && c.index > after)
    if (!seats.length) continue
    if (included >= budget || targets.length === arcLimit) break
    const free = arcLimit - targets.length
    if (targets.length && seats.length > free) break
    targets.push(...seats.slice(0, free).map((s) => s.clip.id))
    included++
  }
  return withSamples({ ...scope, targets, references }, [])
}
export function sampleSelection(scope: MissionScope, map: Atlas) {
  const candidates = map.items.filter(
    (c) => roleOf(scope, c.clip.id) !== 'outside',
  )
  const n = Math.min(candidates.length, arcSamples)
  return Array.from(
    { length: n },
    (_, i) =>
      candidates[Math.round((i * (candidates.length - 1)) / Math.max(n - 1, 1))]
        .clip.id,
  )
}
export function filterSeats(
  map: Atlas,
  filter: 'all' | 'used' | 'flagged',
  scope: MissionScope,
  search: string,
  role?: Cast,
) {
  const text = search.trim().toLocaleLowerCase()
  return map.items.filter((c) => {
    if (role && !role.uses.has(c.index)) return false
    if (filter === 'used' && roleOf(scope, c.clip.id) === 'outside')
      return false
    if (
      filter === 'flagged' &&
      !c.pins.some((p) => p.use.status === 'stale' || p.use.change)
    )
      return false
    if (!text) return true
    const scene = map.scenes[c.scene]
    return [
      c.title,
      scene.title,
      scene.episode,
      String(c.index + 1),
      ...c.pins.map(
        (p) => p.role.versions.find((v) => v.id === p.use.version)?.name,
      ),
    ].some((s) => s?.toLocaleLowerCase().includes(text))
  })
}
export function linkedScenes(doc: Cut, scope: MissionScope) {
  const chosen = new Set([...scope.targets, ...scope.references])
  const shots = new Map(doc.shots.map((s) => [s.id, s]))
  const titles = new Map(
    doc.book?.episodes.flatMap((e) =>
      e.scenes.map((s) => [s.id, s.title] as const),
    ),
  )
  let last = '',
    i = -1
  const selected = new Map<
    number,
    { title: string; scene: number; ids: string[]; editable: string[] }
  >()
  doc.clips.forEach((c) => {
    const title = shots.get(c.shot_id)?.scene.trim() || ''
    const key = c.script?.scene_id
      ? 'scene/' + c.script.scene_id
      : title
        ? 'group/' + title
        : 'clip/' + c.id
    if (last !== key) i++
    last = key
    if (!chosen.has(c.id)) return
    if (!selected.has(i))
      selected.set(i, {
        title: titles.get(c.script?.scene_id ?? '') ?? title,
        scene: i,
        ids: [],
        editable: [],
      })
    const part = selected.get(i)!
    part.ids.push(c.id)
    if (scope.targets.includes(c.id)) part.editable.push(c.id)
  })
  return Array.from(selected.values())
}
export function sceneHandoffs(doc: Cut, m: Mission) {
  if (!m.scope.arc) return []
  return linkedScenes(doc, m.scope)
    .map((part, i) => ({
      ...part,
      link: m.proposal?.links?.find((s) => s.scene === i + 1),
    }))
    .filter((p) => p.editable.length > 0)
}
