import { z } from 'zod'
import type { actions } from '@/api/creative-contacts'
import { apiClient, APIError } from '@/api/client'
import {
  projectPath,
  studioBlob,
  studioConfig,
  studioValue,
  studioWrite,
} from '@/api/creative'
import { matchesChecksum } from '@/api/creative-checksum'
import { assetSchema, studioId, type Format } from '@/api/creative-document'
import {
  partName,
  performanceSchema,
  type MotionWindow,
  type Movement,
  type PerformanceTake,
} from '@/api/creative-performance'
import { pin, type MethodUse } from '@/api/skill-use-contract'

const hash = z.string().regex(/^[a-f0-9]{64}$/)
const rig = z.string().regex(/^[a-z][a-z0-9-]{0,47}\/[1-9][0-9]{0,5}$/)
const name = z
  .string()
  .max(64)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
const frames = z.int().min(1).max(144)
const quality = z.enum(['review', 'fine'])
const method = z.object({
  name,
  description: z.string().max(1024),
  pin: pin.refine((p) => p.provider === 'assets'),
  rigs: z.array(rig).min(1),
})
const cast = z.object({
  rig,
  asset: hash,
  label: z.string().regex(/^[A-Za-z][A-Za-z0-9_]{0,20}$/),
  // Parts that can wear a picture. Absent from an earlier service.
  surfaces: z.array(partName).max(64).optional(),
})
const options = z.discriminatedUnion('available', [
  z.object({ available: z.literal(false), reason: z.string().optional() }),
  z.object({
    available: z.literal(true),
    interchange: z.boolean().optional(),
    locomotion: z.boolean().optional(),
    engine: z.string(),
    build: hash,
    max_frames: frames,
    choices: z.array(method).min(1).max(64),
    cast: z.array(cast).min(1),
  }),
])
const trace = z.object({
  protocol: z.string(),
  skill: name,
  version: z.string(),
  digest: hash,
  considered: z.array(name).min(1).max(4),
  engine: z.string(),
  build: hash,
  asset: hash,
  calls: z.array(z.string()).max(32),
})
export const steps = [
  'build_character',
  'animate_scene',
  'render_frames',
  'export_scene',
] as const
const step = z.enum(steps)
export const directiveSchema = trace
  .extend({
    tool: z.enum([
      'stage_performance',
      'draft_motion',
      'compose_movement',
      'generate_locomotion',
      'retime_grasp',
    ]),
    generator: z
      .object({
        name: z.string().max(64),
        revision: z.string().regex(/^[a-f0-9]{40}$/),
        snapshot: z.string().regex(/^[a-f0-9]{40}$/),
        weights: hash,
        seed: z.int().nonnegative().max(2147483647),
        fps: z.literal(30),
        samples: z.int().positive().max(180),
        frames,
        landmarks: z.literal(17),
        digest: hash,
        limited: z.array(z.string().max(30)).max(50),
        steps: z.int().min(2).max(5),
      })
      .optional(),
    approval: hash,
    steps: z.array(step),
  })
  .refine(
    (v) =>
      (v.tool === 'generate_locomotion') === !!v.generator &&
      v.considered.includes(v.skill) &&
      (v.tool === 'draft_motion'
        ? v.steps.length === 0
        : v.steps.join() === steps.join()),
  )
const count = z.int().nonnegative()
const anchorCheck = z.object({
  samples: count.min(1).max(144),
  max_mm: z.number().nonnegative(),
  worst: count.max(143),
})
const soleCheck = z.object({
  samples: count.min(1).max(144),
  points: count.min(1),
  height_mm: z.number(),
  height_frame: count.max(143),
  slide_mm: z.number().nonnegative(),
  slide_frame: count.max(143),
})
export const contactProof = z
  .object({
    frames: count.max(144),
    hits: z.array(count).max(144),
    prop_visible: z.boolean().optional(),
    anchors: z
      .object({
        L: anchorCheck.optional(),
        R: anchorCheck.optional(),
        grasp: anchorCheck.optional(),
      })
      .optional(),
    soles: z
      .object({ L: soleCheck.optional(), R: soleCheck.optional() })
      .optional(),
  })
  .refine(
    ({ frames, hits, anchors, soles, prop_visible }) =>
      (prop_visible !== false || !hits.length) &&
      Object.values(anchors ?? {}).every(
        (row) => !row || (row.samples <= frames && row.worst < frames),
      ) &&
      (['L', 'R'] as const).every((k) => {
        const r = soles?.[k]
        return (
          !r ||
          (r.samples === anchors?.[k]?.samples &&
            r.height_frame < frames &&
            r.slide_frame < frames)
        )
      }) &&
      hits.every((f, i) => f < frames && (i === 0 || f > hits[i - 1])),
  )
export type ContactProof = z.infer<typeof contactProof>
const proof = z.object({
  replayed: z.boolean(),
  scope: hash,
  digest: hash,
  lab: z.object({
    server: z.literal('blender-mcp'),
    ref: z.string().regex(/^[a-f0-9]{40}$/),
    protocol: z.string(),
    tools: count,
    calls: z.array(z.string()).max(24),
    poster: hash.optional(),
    armature: z.string(),
    data: z.object({
      armatures: count,
      cameras: count,
      lights: count,
      meshes: count,
      actions: count,
      materials: count,
    }),
  }),
  receipt: z
    .object({
      bones: count.optional(),
      vertices: count.optional(),
      triangles: count.optional(),
      weight_error: z.number().nonnegative().optional(),
      elbow_vertices: count.optional(),
      elbow_radius: z.number().nonnegative().optional(),
      prop_check: contactProof.optional(),
      frames: frames.optional(),
      cached: count.optional(),
      completed: frames.optional(),
      produced: count.optional(),
      cpu_ms: count.optional(),
      passes: z
        .array(
          z.object({ done: frames, produced: count.max(32), cpu_ms: count }),
        )
        .min(1)
        .max(8)
        .optional(),
      width: count.optional(),
      height: count.optional(),
      joints: count.optional(),
      channels: count.optional(),
      cameras: count.optional(),
    })
    .refine((r) => !r.prop_check?.frames || r.frames === r.prop_check.frames),
})
export const bakeSchema = z
  .object({
    source: hash,
    quality,
    plan_id: studioId.nullable(),
    stage: z.enum([
      ...steps,
      'queued',
      'running',
      'complete',
      'assemble',
      'interrupted',
      'failed',
      'cancelled',
    ]),
    done: count,
    frames,
    steps: z.partialRecord(step, proof),
    mcp: trace.optional(),
    movie_sha256: hash.optional(),
  })
  .refine(
    (v) =>
      v.done <= v.frames &&
      (v.stage !== 'complete' ||
        (v.mcp && v.movie_sha256 && steps.every((s) => !!v.steps[s]))),
  )
export type StageChoice = z.infer<typeof method>
export type StageRig = z.infer<typeof cast>
export type StageOptions = Extract<z.infer<typeof options>, { available: true }>
export type BakeReceipt = z.infer<typeof bakeSchema>
export type Bake = {
  revision_id: string
  clip_id: string
  source: PerformanceTake
  pin: MethodUse['pin']
  asset: string
  plan_id?: string
  quality: BakeReceipt['quality']
  approve: true
}
// Published exercise figures. The second is the first with flat sheets for three parts.
const samples = {
  'lan/1': {
    bytes: 4_239_092,
    asset: '85d32a80cdf3f35c09e657d19e76a9ea401c34b8bf18ff30e8775915b2dbfeef',
  },
  'lan/2': {
    bytes: 4_256_716,
    asset: '8dad2235baaad365342a6d4526765e4f7b27339df2992620339df5061f7ef78e',
  },
} as const
export type SampleRig = keyof typeof samples
export const sampleRigs = Object.keys(samples) as SampleRig[]
export const isSample = (rig: string): rig is SampleRig =>
  Object.hasOwn(samples, rig)
export const plateOrder = [
  'set',
  'figure',
  'hair',
  'plate',
  'banner',
  'prop',
] as const
export type PlateName = (typeof plateOrder)[number]
export type Plate = { piece: PlateName; png: Blob }
export type FrameUpload = {
  format: Format
  frame: number
  language: 'en' | 'zh'
  planes: Plate[]
  key: string
}
export { actions } from '@/api/creative-contacts'
export type ActingCue = { action: (typeof actions)[number]; touch?: number }
export type ActingScore = {
  action: (typeof actions)[number]
  travel_cm: number
  beat: number
  strength: number
  lead: 'L' | 'R'
  facing: number
  accents: []
  // The frame at which the walk stops. Without it the walk fills the shot, or
  // its first half when a pickup follows.
  arrive?: number
}
export type MotionAlignment = 'source' | 'start' | 'end'
export type MovementRequest = { source: PerformanceTake } & (
  | { preset: ActingScore }
  | {
      movement: Movement
      region: MotionPart
      mirror: boolean
      alignment?: MotionAlignment
    }
)
export type MotionPart = 'body' | 'upper' | 'lower'
export type MotionRegion = MotionPart | 'arm_l' | 'arm_r'
export type SkeletonSample = { version: 'joints/1'; samples: number[][] }
export type MotionMapping = {
  source: PerformanceTake
  joints: SkeletonSample
  alignment?: MotionAlignment
  region: MotionRegion
  mirror: boolean
  plant: boolean
  // Take over these frames of the shot only, and leave the kept ones as they
  // are. Both need a region above the hips.
  window?: MotionWindow
  keep?: MotionWindow[]
}
const fitResult = z.object({
  draft: performanceSchema,
  source_frames: z.int().min(2).max(180),
  scale: z.number().positive(),
  limited: z.array(z.string().max(30)).max(50),
  ground: z.enum(['detected', 'unresolved', 'omitted']),
  kept: z
    .array(
      z
        .object({
          start: z.int().nonnegative(),
          end: z.int().positive(),
          why: z.enum(['asked', 'grip', 'edit', 'short']),
        })
        .refine((w) => w.start < w.end),
    )
    .max(144)
    .optional(),
})
export type FitResult = z.infer<typeof fitResult>
export const stageAPI = {
  async retarget(pid: string, body: MotionMapping, signal?: AbortSignal) {
    return studioValue(
      fitResult,
      await apiClient.post<unknown>(
        projectPath(pid) + '/performance/retarget',
        body,
        { ...studioConfig, signal },
      ),
    )
  },
  async movement(pid: string, body: MovementRequest, signal?: AbortSignal) {
    return studioValue(
      performanceSchema,
      await apiClient.post<unknown>(
        projectPath(pid) + '/performance/preview',
        body,
        { ...studioConfig, signal },
      ),
    )
  },
  async layers(pid: string, input: FrameUpload) {
    const { format, frame, language, planes, key } = input
    const bounds = (
      { wide: [1280, 720], tall: [720, 1280], square: [1080, 1080] } as const
    )[format]
    const parts = plateOrder.filter((p) =>
      planes.some(({ piece }) => p === piece),
    )
    if (
      !bounds ||
      !['zh', 'en'].includes(language) ||
      !Number.isInteger(frame) ||
      frame < 0 ||
      frame >= 43200 ||
      !parts.length ||
      planes.length !== parts.length ||
      planes.some(
        ({ piece, png }, i) =>
          piece !== parts[i] ||
          png.type !== 'image/png' ||
          !png.size ||
          png.size > 5 * 1024 * 1024,
      )
    )
      throw new APIError(422, 'INVALID_ASSET', 'invalid_media')
    const files = planes.map(
      ({ piece, png }) =>
        new File([png], piece + '.png', { type: 'image/png' }),
    )
    const query = new URLSearchParams({
      gate: format,
      frame: String(frame),
      language,
    })
    const { items } = studioValue(
      z.object({ items: z.array(assetSchema).length(planes.length) }),
      await apiClient.uploadRepeated<unknown>(
        projectPath(pid) + '/stage-frames/uploads?' + query,
        'file',
        files,
        undefined,
        studioWrite(key, 120000),
      ),
    )
    if (
      new Set(items.map((a) => a.id)).size !== items.length ||
      items.some(({ origin, kind, properties }, i) => {
        const r = origin.plate
        return (
          kind !== 'image' ||
          origin.kind !== 'upload' ||
          origin.kit !== 'stage-frame/1' ||
          origin.piece !== parts[i] ||
          !r ||
          r.frame !== frame ||
          r.format !== format ||
          r.x + r.width > 1000 ||
          r.y + r.height > 1000 ||
          [r.x, r.y, r.width, r.height].some((v) => v % 25 !== 0) ||
          properties.width !== (bounds[0] * r.width) / 1000 ||
          properties.height !== (bounds[1] * r.height) / 1000
        )
      })
    )
      throw new APIError(502, 'INVALID_ASSET', 'invalid_media')
    return items
  },
  async catalog(pid: string, signal?: AbortSignal) {
    return studioValue(
      options,
      await apiClient.get<unknown>(projectPath(pid) + '/performance', {
        ...studioConfig,
        signal,
      }),
    )
  },
  async model(
    pid: string,
    source: { asset: string } | SampleRig,
    signal?: AbortSignal,
  ) {
    // A registered rig must succeed by its own digest, even if the sample is available.
    const sample = typeof source === 'string'
    const { asset, bytes } = sample
      ? samples[source]
      : { ...source, bytes: 64 * 1024 ** 2 }
    const path = sample
      ? '/samples/' + source + '/model'
      : '/performance/rigs/' + hash.parse(asset)
    const glb = await studioBlob(
      projectPath(pid) + path,
      ['model/gltf-binary'],
      bytes,
      signal,
    )
    if (!(await matchesChecksum(glb, asset)))
      throw new Error('performance_asset_changed')
    return glb.arrayBuffer()
  },
}
