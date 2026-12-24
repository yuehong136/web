import { z } from 'zod'
import { performanceSchema, shelfSchema } from '@/api/creative-performance'
import { adoptedSchema } from '@/api/creative-takes'

import {
  bookSchema,
  sceneImpactSchema,
  scriptSchema,
  studioId,
} from '@/api/creative-script'
export { studioId }
const id = studioId
const orientation = z.enum(['wide', 'tall', 'square'])
const fit = z.enum(['cover', 'contain'])
const frame = z.number().int().min(0).max(43200)
const span = frame.positive()
const color = z.string().regex(/^#[a-f0-9]{6}$/i)
const coord = z.number().int().min(-1000).max(1000)
const extent = z.number().int().min(1).max(2000)
const point = coord.min(0)
const pivot = z.strictObject({
  x: point,
  y: point,
  angle: z.number().int().min(-180).max(180),
})
const mount = z.strictObject({
  id: z.string().min(1).max(64),
  x: coord,
  y: coord,
  width: extent,
  height: extent,
  pivot,
})
export const studioTile = mount.omit({ id: true })
const layer = z
  .strictObject({
    id,
    kind: z.enum(['rect', 'image', 'text', 'ink']),
    asset_id: id.nullable(),
    text: z.string().max(280),
    color,
    font: z.string().max(64),
    size: z.number().int().min(1).max(300),
    x: coord,
    y: coord,
    width: extent,
    height: extent,
    fit,
    visible: z.boolean(),
    opacity: z.number().int().min(0).max(100),
    locked: z.boolean(),
    pivot: pivot.optional(),
    points: z.array(z.tuple([point, point])).max(800),
  })
  .refine((l) => l.kind === 'image' || !l.pivot)
const shot = z.strictObject({
  id,
  title: z.string().min(1).max(120),
  scene: z.string().max(64),
  note: z.string().max(1000),
  takes: z.array(z.strictObject({ id, asset_id: id })).max(32),
})
const placement = { id, in_frame: frame, frames: span, locked: z.boolean() }
const clip = z.strictObject({
  ...placement,
  script: scriptSchema.optional(),
  performance: performanceSchema.optional(),
  shot_id: id,
  take_id: id.nullable(),
  fit,
})
const audio = z.strictObject({
  ...placement,
  asset_id: id,
  track: z.enum(['a1', 'a2']),
  start: frame,
  volume: z.number().int().min(0).max(200),
})

// Never drop fields of a newer document during a round trip.
export const cutSchema = z.strictObject({
  schema_version: z.literal('studio/1'),
  format: orientation,
  board: z.strictObject({
    format: orientation,
    color,
    layers: z.array(layer).max(48),
  }),
  book: bookSchema.optional(),
  motions: shelfSchema.optional(),
  shots: z.array(shot).max(2048),
  clips: z.array(clip).max(2048),
  audio: z.array(audio).max(512),
})
export type Cut = z.infer<typeof cutSchema>
export type Format = Cut['format']
export type Layer = Cut['board']['layers'][number]
export type Shot = Cut['shots'][number]
export type Clip = Cut['clips'][number]
export type Sound = Cut['audio'][number]
export const projectSchema = z.object({
  id,
  title: z.string(),
  updated_at: z.string(),
})
export const branchSchema = projectSchema.extend({
  head: z.number().int().positive(),
})
export const listedProjectSchema = projectSchema.extend({
  branches: z
    .array(
      branchSchema.extend({
        head_label: z.string().optional(),
        cover_id: id.nullable(),
        board_preview: z
          .strictObject({ revision_id: id, frozen_id: id.nullable() })
          .optional(),
        clips: z.number().int().nonnegative(),
        layers: z.number().int().nonnegative(),
        frames: frame,
      }),
    )
    .min(1),
})
export const createdProjectSchema = projectSchema.extend({ branch_id: id })
export type ListedProject = z.infer<typeof listedProjectSchema>
export const historySchema = z.object({
  id,
  number: z.number().int().positive(),
  label: z.string(),
  branch_id: id,
  parent_id: id.nullable(),
  created_at: z.string(),
})
const track = z.enum(['board', 'v1', 'a1', 'a2'])
const impact = z.object({
  sequence: sceneImpactSchema.optional(),
  takes: adoptedSchema.optional(),
  placements: z.array(
    z.object({
      id,
      track,
      change: z.enum(['added', 'removed', 'changed', 'lock']),
      uses: z.number().int().nonnegative(),
      before: id.nullable(),
      after: id.nullable(),
      start: frame.nullable(),
      frames: span.nullable(),
    }),
  ),
  board: z.boolean(),
  shots: z.boolean(),
  duration: frame,
  previous_duration: frame,
})
export const previewSchema = z.object({
  base: id,
  proof: z.string().regex(/^[a-f0-9]{64}$/),
  impact,
  dispatches: z.literal(0),
})
export const revisionSchema = historySchema.extend({ document: cutSchema })
export const assetSchema = z.object({
  id,
  name: z.string(),
  digest: z.string().regex(/^[a-f0-9]{64}$/),
  size: z.number().int().positive(),
  kind: z.enum(['image', 'video', 'audio']),
  created_at: z.string(),
  properties: z.object({
    width: z.number().int(),
    height: z.number().int(),
    sound: z.boolean(),
    audio_samples: z.number().int().positive().max(86400000).optional(),
    frames: frame,
    source_width: z.number().optional(),
    source_height: z.number().optional(),
    source_rate: z.string().nullish(),
    waveform: z.array(z.number().min(0).max(128)).max(160).optional(),
  }),
  variants: z.array(z.enum(['proxy', 'poster', 'original'])),
  origin: z.object({
    kind: z.enum([
      'upload',
      'board',
      'gallery',
      'artwork',
      'video',
      'shoot',
      'voice',
      'sample',
      'render',
      'performance',
    ]),
    action: z.enum(['frame', 'camera', 'layout', 'motion', 'edit']).optional(),
    index: z.number().int().min(0).max(3).optional(),
    kit: z.string().max(64).optional(),
    piece: z.string().max(64).optional(),
    plate: z
      .object({
        format: orientation,
        frame,
        x: point,
        y: point,
        width: extent.max(1000),
        height: extent.max(1000),
      })
      .optional(),
    pose: z.array(mount).max(48).optional(),
    socket: z.tuple([point, point]).optional(),
    raw: z.boolean().optional(),
    revision_id: id.optional(),
    source_id: id.optional(),
    file_id: id.optional(),
    clip_id: id.optional(),
    motion: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
  }),
})
export const snapshotSchema = z.object({
  project: projectSchema,
  branches: z.array(branchSchema),
  revision: revisionSchema,
  assets: z.array(assetSchema),
  history: z.array(historySchema),
})
export const usesSchema = z.object({
  items: z.array(
    z.object({
      id,
      title: z.string(),
      branch_id: id,
      track,
      start: frame.nullable(),
    }),
  ),
})
const dimensions = z.tuple([z.number().positive(), z.number().positive()])
export const capabilitySchema = z.discriminatedUnion('enabled', [
  z.object({ enabled: z.literal(false), shared_inbox: z.boolean().optional() }),
  z.object({
    enabled: z.literal(true),
    fps: z.literal(24),
    planner: z.boolean(),
    blender: z.boolean().optional(),
    performance: z.literal('performance/1').optional(),
    frame_layers: z.literal('stage-frame/1').optional(),
    board_exports: z
      .array(z.enum(['psd', 'ora']))
      .max(2)
      .optional(),
    shoots: z.boolean().optional(),
    skills: z.boolean().optional(),
    skill_render: z.boolean().optional(),
    director: z.boolean().optional(),
    sequence: z.boolean().optional(),
    production: z.boolean().optional(),
    collaboration: z.boolean().optional(),
    shared_inbox: z.boolean().optional(),
    windward: z.boolean().optional(),
    lan: z.boolean().optional(),
    pivots: z.boolean().optional(),
    media: z.boolean(),
    fonts: z.array(z.object({ key: z.string(), family: z.string() })),
    formats: z.object({
      wide: dimensions,
      tall: dimensions,
      square: dimensions,
    }),
  }),
])
export type StudioCapabilities = Extract<
  z.infer<typeof capabilitySchema>,
  { enabled: true }
>
export type Project = z.infer<typeof projectSchema>
export type Branch = z.infer<typeof branchSchema>
export type Revision = z.infer<typeof revisionSchema>
export type Asset = z.infer<typeof assetSchema>
export type Snapshot = z.infer<typeof snapshotSchema>
export type Preview = z.infer<typeof previewSchema>
export interface Edit {
  label: string
  document: Cut
}
export interface Reference {
  kind: 'gallery' | 'artwork' | 'video'
  source_id: string
  file_id: string
  name: string
}
