import { z } from 'zod'

export const studioId = z.string().regex(/^[a-f0-9]{32}$/)
const id = studioId
const title = z.string().min(1).max(120)
const note = z.string().max(600)
const sample = z.number().int().min(0).max(86400000)
const look = z.strictObject({ id, name: title, note, asset_id: id.nullable() })
const role = z.strictObject({
  id,
  kind: z.enum(['character', 'prop', 'place']),
  versions: z.array(look).min(1).max(48),
})
export const PIN_LIMIT = 24
const pin = z.strictObject({
  role_id: id,
  version_id: id,
  exception: z.string().max(160),
})
const voice = z.strictObject({
  asset_id: id,
  in_sample: sample,
  samples: sample.positive(),
  volume: z.number().int().min(0).max(200),
})
const line = z.strictObject({
  id,
  speaker: z.string().max(48),
  text: z.string().min(1).max(280),
  start: sample,
  end: sample,
  subtitle: z.boolean(),
  voice: voice.nullable(),
})
const scene = z.strictObject({ id, title, note })
const episode = z.strictObject({
  id,
  title,
  scenes: z.array(scene).min(1).max(512),
})
const point = z.number().int().min(0).max(1000)
const camera = z.strictObject({
  id,
  title,
  keys: z
    .array(
      z.strictObject({
        at: z.number().int().min(0).max(10000),
        x: point,
        y: point,
        zoom: z.number().int().min(100).max(250),
      }),
    )
    .min(2)
    .max(8),
})
export const bookSchema = z.strictObject({
  episodes: z.array(episode).max(128),
  roles: z.array(role).max(256),
  cameras: z.array(camera).max(64),
})
export const scriptSchema = z.strictObject({
  scene_id: id.nullable(),
  pins: z.array(pin).max(PIN_LIMIT),
  lines: z.array(line).max(128),
})
export const sceneImpactSchema = z.object({
  book: z.boolean(),
  dirty: z.array(id),
  removed: z.array(id),
  reusable: z.array(id),
  risks: z.array(id),
})
export type Book = z.infer<typeof bookSchema>
export type Script = z.infer<typeof scriptSchema>
export type Episode = z.infer<typeof episode>
export type Scene = z.infer<typeof scene>
export type Look = z.infer<typeof look>
export type Role = z.infer<typeof role>
export type Pin = z.infer<typeof pin>
export type Cue = z.infer<typeof line>
export type Voice = z.infer<typeof voice>
export type Camera = z.infer<typeof camera>
