import type { Cut } from '@/api/creative-document'
import { bookSchema, scriptSchema } from '@/api/creative-script'
import { TICK } from './dialogue-clock'
import { check, type Library } from './timeline'

export function validateScript(previous: Cut, doc: Cut, assets: Library) {
  if (!doc.book && !doc.clips.some((clip) => clip.script)) return
  if (doc.book) check(bookSchema.safeParse(doc.book).success, 'invalid_book')
  const ids = new Set<string>()
  function register(id: string) {
    check(!ids.has(id), 'invalid_book')
    ids.add(id)
  }
  for (const shot of doc.shots) {
    register(shot.id)
    for (const t of shot.takes) register(t.id)
  }
  for (const item of [...doc.clips, ...doc.audio, ...doc.board.layers])
    register(item.id)
  const scenes = new Map<string, string>()
  for (const ep of doc.book?.episodes ?? []) {
    register(ep.id)
    check(ep.title.trim(), 'title_required')
    for (const scene of ep.scenes) {
      register(scene.id)
      check(scene.title.trim(), 'title_required')
      scenes.set(scene.id, ep.id)
    }
  }
  const old = new Map(
    previous.book?.roles.flatMap((r) =>
      r.versions.map((v) => [v.id, { role: r, v }] as const),
    ),
  )
  const versions = new Map<string, string>()
  for (const r of doc.book?.roles ?? []) {
    register(r.id)
    for (const v of r.versions) {
      register(v.id)
      check(v.name.trim(), 'title_required')
      if (v.asset_id)
        check(assets.get(v.asset_id)?.kind === 'image', 'invalid_source')
      const prior = old.get(v.id)
      if (prior)
        check(
          prior.role.id === r.id &&
            prior.role.kind === r.kind &&
            v.name === prior.v.name &&
            v.note === prior.v.note &&
            v.asset_id === prior.v.asset_id,
          'look_changed',
        )
      versions.set(v.id, r.id)
    }
  }
  for (const camera of doc.book?.cameras ?? []) {
    register(camera.id)
    check(
      camera.title.trim() &&
        camera.keys[0].at === 0 &&
        camera.keys.at(-1)?.at === 10000 &&
        camera.keys.every((k, i) => i === 0 || camera.keys[i - 1].at < k.at),
      'invalid_book',
    )
  }
  let scene: string | null = null,
    episode: string | undefined
  const seen = new Set<string>()
  for (const clip of doc.clips) {
    const script = clip.script
    const id = script?.scene_id ?? null
    const parent = id ? scenes.get(id) : undefined
    if (id) {
      check(parent, 'invalid_book')
      check(
        (scene === id || !seen.has(id)) &&
          (parent === episode || !seen.has(parent)),
        'scene_gap',
      )
      seen.add(id)
      seen.add(parent)
    }
    scene = id
    episode = parent
    if (!script) continue
    check(scriptSchema.safeParse(script).success, 'invalid_cue')
    check(
      new Set(script.pins.map((p) => p.role_id)).size === script.pins.length &&
        script.pins.every((p) => versions.get(p.version_id) === p.role_id),
      'invalid_book',
    )
    let end = 0
    for (const cue of script.lines) {
      register(cue.id)
      check(
        cue.text.trim() &&
          !/[\r\n]|-->/.test(cue.text) &&
          cue.start >= end &&
          cue.end - cue.start >= 48 &&
          cue.end <= clip.frames * TICK,
        'invalid_cue',
      )
      end = cue.end
      if (cue.voice) {
        const asset = assets.get(cue.voice.asset_id)
        check(
          asset?.properties.sound &&
            cue.voice.samples <= cue.end - cue.start &&
            cue.voice.in_sample + cue.voice.samples <=
              asset.properties.frames * TICK,
          'invalid_sound',
        )
      }
    }
  }
  check(ids.size <= 10000, 'object_limit')
}
