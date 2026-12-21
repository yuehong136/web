import isEqual from 'lodash/isEqual'
import type { Cut, Asset } from '@/api/creative-document'
import type { MergePlan, ConflictChoices } from '@/api/creative-team'
import type { Label, useText } from './common'
import { timecode } from './timeline'

export type Conflict = MergePlan['conflicts'][number]
type Tx = ReturnType<typeof useText>
const titles: Record<string, Label> = {
  layers: 'layers',
  clips: 'tmClip',
  shots: 'tmShot',
  audio: 'audio',
  roles: 'tmRole',
  episodes: 'tmEpisodes',
  cameras: 'tmCamera',
  format: 'tmSize',
  board: 'board',
  order: 'tmOrder',
  color: 'color',
  frames: 'rvLength',
  start: 'startPosition',
  end: 'tmEnd',
  in_frame: 'tmFirstFrame',
  asset_id: 'tmPicture',
  take_id: 'tmTakes',
  shot_id: 'tmShot',
  takes: 'tmTakes',
  visible: 'tmShow',
  title: 'rvTitleDelta',
  role_id: 'tmRole',
  version_id: 'tmVersion',
  versions: 'tmVersion',
  pins: 'rvLook',
  locked: 'lock',
  script: 'notes',
  note: 'notes',
  fit: 'tmFit',
  scene: 'scene',
  scene_id: 'scene',
  scenes: 'scene',
  name: 'tmRoleName',
  lines: 'rvDialogue',
  text: 'text',
  font: 'font',
  size: 'size',
  kind: 'tmType',
  width: 'width',
  height: 'height',
  opacity: 'opacity',
  points: 'tmInk',
  volume: 'tmVolume',
  subtitle: 'tmSubtitle',
  speaker: 'tmSpeaking',
  track: 'tmTrack',
  keys: 'tmKey',
  voice: 'sound',
  id: 'tmVersion',
  exception: 'notes',
}
const keys = (name: string, tx: Tx) =>
  Object.hasOwn(titles, name) ? tx(titles[name]) : name
export function itemNames(cuts: Cut[], assets: Asset[]) {
  const names = new Map(assets.map((a) => [a.id, a.name]))
  for (const d of cuts) {
    for (const s of d.shots) {
      names.set(s.id, s.title)
      for (const t of s.takes)
        names.set(t.id, names.get(t.asset_id) ?? t.id.slice(0, 6))
    }
    for (const [i, c] of d.clips.entries())
      names.set(c.id, '#' + (i + 1) + ' ' + (names.get(c.shot_id) ?? ''))
    for (const a of d.audio) names.set(a.id, names.get(a.asset_id) ?? a.track)
    for (const l of d.board.layers)
      names.set(l.id, l.text || names.get(l.asset_id ?? '') || l.color)
    for (const r of d.book?.roles ?? []) {
      for (const v of r.versions) names.set(v.id, v.name)
      names.set(r.id, r.versions.at(-1)?.name ?? r.kind)
    }
    for (const e of d.book?.episodes ?? []) {
      names.set(e.id, e.title)
      for (const s of e.scenes) names.set(s.id, s.title)
    }
    for (const c of d.book?.cameras ?? []) names.set(c.id, c.title)
  }
  return names
}
const identifiable = (v: string) => /^[0-9a-f]{32}$/.test(v)
export function conflictTitle(key: string, names: Map<string, string>, tx: Tx) {
  return key
    .split('/')
    .map((k) => names.get(k) ?? (identifiable(k) ? k.slice(0, 6) : keys(k, tx)))
    .join(' · ')
}

export function remaining(
  picks: ConflictChoices,
  conflicts: Conflict[],
  after = -1,
) {
  return conflicts
    .slice(after + 1)
    .concat(conflicts.slice(0, after + 1))
    .find((n) => !Object.hasOwn(picks, n.key))?.key
}
const obj = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v)
function display(
  value: unknown,
  field: string,
  path: string[],
  names: Map<string, string>,
  tx: Tx,
) {
  if (typeof value === 'boolean') return tx(value ? 'tmOn' : 'tmOff')
  if (typeof value === 'number') {
    if (field === 'frames') return tx('frames', { n: value })
    if (['in_frame', 'start'].includes(field) && !path.includes('lines'))
      return timecode(value)
    if (['in_sample', 'samples', 'start', 'end'].includes(field))
      return tx('tmSample', { n: value })
    if (['opacity', 'zoom', 'volume'].includes(field)) return value + '%'
    return String(value)
  }
  if (typeof value !== 'string' || !value) return '—'
  if (
    identifiable(value) &&
    (field === 'id' || field.endsWith('_id') || path.includes('order'))
  ) {
    const title = names.get(value)
    return (title ? title + ' · ' : '') + value.slice(0, 7)
  }
  if (
    field === 'format' &&
    (value === 'wide' || value === 'tall' || value === 'square')
  )
    return tx(value)
  if (field === 'fit' && (value === 'cover' || value === 'contain'))
    return tx(value)
  return value
}
export function changedFields(
  c: Conflict,
  names: Map<string, string>,
  tx: Tx,
  limit: number,
) {
  const rows: { label: string; values: string[] }[] = []
  const path = c.key.split('/')
  const walk = (a: unknown, b: unknown, d: unknown, parts: string[]) => {
    if (rows.length > limit || isEqual(b, d)) return
    const list = [a, b, d]
    const key = parts.at(-1)!
    if (list.some(Array.isArray)) {
      const [one, two, three] = list.map((v) => (Array.isArray(v) ? v : []))
      for (
        let i = 0;
        i < Math.max(one.length, two.length, three.length) &&
        rows.length <= limit;
        i++
      )
        walk(one[i], two[i], three[i], [...parts, '#' + (i + 1)])
    } else if (list.some(obj)) {
      const [one, two, three] = list.map((v) => (obj(v) ? v : {}))
      for (const k of new Set([...Object.keys(two), ...Object.keys(three)]))
        walk(one[k], two[k], three[k], [...parts, k])
    } else {
      rows.push({
        label: parts.map((k) => keys(k, tx)).join(' · '),
        values: list.map((v) => display(v, key, parts, names, tx)),
      })
    }
  }
  walk(c.base, c.current, c.incoming, [
    path.at(-1) === 'order' ? 'order' : path[0],
    ...(path[0] === 'board'
      ? path.slice(1)
      : path[0] === 'shots'
        ? path.slice(2)
        : []),
  ])
  return rows
}
export function unlocked(prev: Cut, next: Cut) {
  const locked = new Set(
    [...prev.clips, ...prev.audio, ...prev.board.layers]
      .filter((c) => c.locked)
      .map((c) => c.id),
  )
  return [...next.clips, ...next.audio, ...next.board.layers].filter(
    (c) => locked.has(c.id) && !c.locked,
  ).length
}

export function directionChanges(prev: Cut, next: Cut) {
  const old = new Map(prev.shots.map((s) => [s.id, s]))
  return next.shots.flatMap((s) => {
    const before = old.get(s.id)
    if (!before) return []
    return (['scene', 'note'] as const)
      .filter((k) => s[k] !== before[k])
      .map((k) => ({
        key: s.id + k,
        title: s.title,
        label: k === 'scene' ? ('scene' as const) : ('notes' as const),
        before: before[k],
        after: s[k],
      }))
  })
}
