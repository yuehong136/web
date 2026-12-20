import { newId } from '@/api/creative'
import type { Clip, Cut } from '@/api/creative-document'
import type { Book, Episode, Scene } from '@/api/creative-script'
import { clonePlacement, emptyScript } from './dialogue-clock'
import { check, type Segment, type Timeline, type SceneEdit } from './timeline'

export function bookOf(doc: Cut): Book {
  return doc.book ?? { episodes: [], roles: [], cameras: [] }
}
export type Block = {
  id: string
  scene?: Scene
  episode?: Episode
  items: Segment[]
  start: number
  end: number
}

export function sceneTree(doc: Cut, timeline: Timeline) {
  const catalog = bookOf(doc)
  const table = new Map(
    catalog.episodes.flatMap((episode) =>
      episode.scenes.map((scene) => [scene.id, { episode, scene }] as const),
    ),
  )
  const blocks: Block[] = []
  const latest = new Map(
    catalog.roles.map((role) => [role.id, role.versions.at(-1)?.id]),
  )
  const risks = new Set<string>()
  const locate = new Map<string, Block>()
  const scenes = new Map<string, Block>()
  const chapters: { episode?: Episode; blocks: Block[] }[] = []
  for (const item of timeline.video) {
    const c = item.clip
    const sceneId = c.script?.scene_id
    const source = sceneId ? table.get(sceneId) : undefined
    let block = blocks.at(-1)
    if (!block || block.scene?.id !== source?.scene.id) {
      block = {
        id: source?.scene.id ?? c.id,
        ...source,
        items: [],
        start: item.start,
        end: item.end,
      }
      blocks.push(block)
      if (
        !chapters.length ||
        chapters.at(-1)?.episode?.id !== block.episode?.id
      )
        chapters.push({ episode: block.episode, blocks: [] })
      chapters.at(-1)!.blocks.push(block)
      if (block.scene) scenes.set(block.scene.id, block)
    }
    block.items.push(item)
    block.end = item.end
    locate.set(c.id, block)
    if (
      c.script?.pins.some(
        (pin) =>
          !pin.exception.trim() && latest.get(pin.role_id) !== pin.version_id,
      )
    )
      risks.add(c.id)
  }
  return { blocks, chapters, risks, locate, scenes, catalog }
}
export type Tree = ReturnType<typeof sceneTree>

function assign(clip: Clip, scene_id: string) {
  return { ...clip, script: { ...(clip.script ?? emptyScript()), scene_id } }
}
export function groupShots(
  doc: Cut,
  episodeName: string | ((n: number) => string),
): Cut {
  const book = bookOf(doc)
  const episodes = book.episodes.slice()
  const shots = new Map(doc.shots.map((s) => [s.id, s]))
  let previous = '',
    group: Episode | undefined
  let changed = false
  const clips = doc.clips.map((clip) => {
    if (clip.script?.scene_id || clip.locked) {
      previous = ''
      group = undefined
      return clip
    }
    if (!group || group.scenes.length >= 512) {
      group = {
        id: newId(),
        title:
          typeof episodeName === 'function'
            ? episodeName(episodes.length + 1)
            : episodeName + ' ' + (episodes.length + 1),
        scenes: [],
      }
      episodes.push(group)
      previous = ''
    }
    const shot = shots.get(clip.shot_id)
    check(shot, 'invalid_shot')
    const token = shot.scene.trim() || shot.id
    if (token !== previous)
      group.scenes.push({
        id: newId(),
        title: shot.scene.trim() || shot.title,
        note: '',
      })
    previous = token
    changed = true
    return assign(clip, group.scenes.at(-1)!.id)
  })
  check(changed, 'placement_locked')
  return { ...doc, clips, book: { ...book, episodes } }
}

// The master time is the placement order. Catalog order never silently reorders the cut.
function rebuild(
  doc: Cut,
  clips: Clip[],
  pairs: Map<string, { episode: Episode; scene: Scene }>,
): Cut {
  const episodes: Episode[] = []
  for (const clip of clips) {
    const id = clip.script?.scene_id
    if (!id) continue
    const entry = pairs.get(id)
    check(entry, 'invalid_book')
    if (episodes.at(-1)?.id !== entry.episode.id)
      episodes.push({ ...entry.episode, scenes: [] })
    const scenes = episodes.at(-1)!.scenes
    if (scenes.at(-1)?.id !== id) scenes.push(entry.scene)
  }
  return { ...doc, clips, book: { ...bookOf(doc), episodes } }
}
function catalogOf(doc: Cut) {
  return new Map(
    bookOf(doc).episodes.flatMap((episode) =>
      episode.scenes.map((scene) => [scene.id, { episode, scene }] as const),
    ),
  )
}
export function divide(doc: Cut, item: Segment, episodeName?: string): Cut {
  const pairs = catalogOf(doc)
  const id = item.clip.script?.scene_id
  const entry = id && pairs.get(id)
  check(entry, 'scene_missing')
  const same = doc.clips[item.index - 1]?.script?.scene_id === id
  const previous = doc.clips[item.index - 1]?.script?.scene_id
  const chapter = previous && pairs.get(previous)?.episode.id
  check(episodeName ? chapter === entry.episode.id : same, 'scene_boundary')
  const next = episodeName
    ? { id: newId(), title: episodeName, scenes: [] }
    : entry.episode
  const scene = same
    ? { id: newId(), title: item.shot.title, note: entry.scene.note }
    : entry.scene
  pairs.set(scene.id, { episode: next, scene })
  const clips = doc.clips.map((clip, i) => {
    const key = clip.script?.scene_id
    if (!key || i < item.index) return clip
    if (key === id) return same ? assign(clip, scene.id) : clip
    const record = pairs.get(key)
    if (record && record.episode.id === entry.episode.id)
      pairs.set(key, { ...record, episode: next })
    return clip
  })
  return rebuild(doc, clips, pairs)
}
export function mergeBefore(doc: Cut, block: Block) {
  const id = doc.clips[block.items[0].index - 1]?.script?.scene_id
  check(block.scene && id, 'scene_boundary')
  return rebuild(
    doc,
    doc.clips.map((c) => (c.script?.scene_id === block.id ? assign(c, id) : c)),
    catalogOf(doc),
  )
}

// Number variations within the episode. Reserve suffix space before truncating
// the source, including when the last character is a surrogate pair.
export function sceneCopyName(episode: Episode, title: string, label: string) {
  const used = new Set(episode.scenes.map((s) => s.title.trim()))
  const marker = ' ' + label
  let stem = title.trim()
  while (stem) {
    const base = stem.replace(/ \d+$/, '')
    if (!base.endsWith(marker)) break
    stem = base.slice(0, -marker.length).trimEnd()
  }
  for (let n = 1; ; n++) {
    const suffix = n === 1 ? marker : marker + ' ' + n
    const prefix = (stem || title)
      .slice(0, 120 - suffix.length)
      .replace(/[\uD800-\uDBFF]$/, '')
      .trimEnd()
    const name = prefix + suffix
    if (!used.has(name)) return name
  }
}

export function duplicateScene(
  doc: Cut,
  block: Block,
  title: string,
): SceneEdit {
  check(block.scene && block.episode, 'scene_missing')
  const pairs = catalogOf(doc)
  const id = newId()
  pairs.set(id, {
    scene: { ...block.scene, id, title },
    episode: block.episode,
  })
  const extra = block.items.map((x) => clonePlacement(x.clip, newId(), id))
  const clips = doc.clips.slice()
  clips.splice(block.items.at(-1)!.index + 1, 0, ...extra)
  return {
    document: rebuild(doc, clips, pairs),
    frame: block.end,
    focus: extra[0].id,
  }
}

export function moveScene(doc: Cut, block: Block, neighbor: Block): SceneEdit {
  check(
    block.episode && block.episode.id === neighbor.episode?.id,
    'scene_boundary',
  )
  const left = block.start < neighbor.start ? block : neighbor
  const right = block.start < neighbor.start ? neighbor : block
  check(left.end === right.start, 'scene_boundary')
  const clips = doc.clips.slice()
  const both = [...right.items, ...left.items]
  clips.splice(left.items[0].index, both.length, ...both.map((s) => s.clip))
  return {
    document: rebuild(doc, clips, catalogOf(doc)),
    frame: left === block ? left.start + (right.end - right.start) : left.start,
    focus: block.items[0].clip.id,
  }
}

export function describeScene(
  doc: Cut,
  id: string,
  field: 'note' | 'title',
  value: string,
) {
  const book = bookOf(doc)
  return {
    ...doc,
    book: {
      ...book,
      episodes: book.episodes.map((ep) => ({
        ...ep,
        ...(ep.id === id && field === 'title' ? { title: value } : {}),
        scenes: ep.scenes.map((scene) =>
          scene.id === id ? { ...scene, [field]: value } : scene,
        ),
      })),
    },
  }
}
