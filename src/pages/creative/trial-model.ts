import type { Snapshot, StudioCapabilities } from '@/api/creative-document'
import type { MethodHost } from '@/api/skill-use-contract'
import type { MissionScope } from '@/api/creative-missions'
import type { Choice } from '@/components/skill-use/model'
import type { ContinuityIndex } from '@/api/creative-continuity'
import { subjects } from './direction'
import {
  decorate,
  restricted,
  maxTargets,
  roleOf,
  type Role,
} from './director-model'
import {
  sceneIndex,
  arcLimit,
  sceneLimit,
  selectedScenes,
} from './sequence-model'

export type { Origin } from './trial-location'
type TrialInput = {
  data: Snapshot
  caps: StudioCapabilities
  index?: ContinuityIndex
  choices: Choice[]
  host: MethodHost
  language: MissionScope['language']
}
export function trialScope({
  data,
  caps,
  index,
  choices,
  host,
  language,
}: TrialInput) {
  const { revision: r, assets } = data
  const library = new Map(assets.map((a) => [a.id, a]))
  const rows = decorate(r, subjects(r, caps, library))
  const title = choices.some((c) => c.tool === 'title/1')
  const camera = choices.some((c) => c.tool === 'camera/1')
  const atlas = index ? sceneIndex(r.document, index, rows) : undefined
  const useArc = !!atlas && !title
  const candidates = rows.filter((row) =>
    row.clip ? !title || camera : row.layer?.kind === 'text' && title,
  )
  const clips = new Map(atlas?.items.map((i) => [i.clip.id, i]))
  const items = candidates.map((row) => {
    const seat = clips.get(row.id)
    return {
      row,
      scene: seat && atlas?.scenes[seat.scene].title,
      issue: seat?.issue ?? restricted(row, null),
    }
  })
  const initial: MissionScope = {
    language,
    revision_id: r.id,
    fields: [],
    skills: [],
    image_id: null,
    video_id: null,
    previous_id: null,
    targets: [],
    references: [],
    methods: { host, uses: choices.map((c) => c.use) },
    ...(useArc
      ? { arc: { pace: 'steady' as const, samples: [], auto_trial: camera } }
      : {}),
  }
  function set(
    s: MissionScope,
    id: string,
    role: Role,
  ): MissionScope | undefined {
    const item = items.find((i) => i.row.id === id)
    if (!item || (role === 'edit' && item.issue)) return
    if (role === roleOf(s, id)) return s
    const targets = s.targets.filter((k) => k !== id),
      references = s.references.filter((k) => k !== id)
    if (role === 'edit') targets.push(id)
    if (role === 'reference') references.push(id)
    if (
      targets.length > (useArc ? arcLimit : maxTargets) ||
      references.length > maxTargets
    )
      return
    const next = { ...s, targets, references }
    if (useArc && atlas && selectedScenes(next, atlas).size > sceneLimit) return
    return next
  }
  // A bounded first audition, with the rest left untouched until the user deliberately selects them.
  let scope = initial
  for (const { row, issue } of items) {
    if (scope.targets.length >= 3) break
    if (!issue) scope = set(scope, row.id, 'edit') ?? scope
  }
  return { items, scope, set, camera }
}
