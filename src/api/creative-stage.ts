import { z } from 'zod'
import { apiClient } from '@/api/client'
import {
  projectPath,
  studioBlob,
  studioConfig,
  studioValue,
} from '@/api/creative'
import { matchesChecksum } from '@/api/creative-checksum'
import { studioId } from '@/api/creative-document'
import type { PerformanceTake } from '@/api/creative-performance'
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
})
const options = z.discriminatedUnion('available', [
  z.object({ available: z.literal(false), reason: z.string().optional() }),
  z.object({
    available: z.literal(true),
    interchange: z.boolean().optional(),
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
    tool: z.enum(['stage_performance', 'draft_motion']),
    approval: hash,
    steps: z.array(step),
  })
  .refine(
    (v) =>
      v.considered.includes(v.skill) &&
      (v.tool === 'draft_motion'
        ? v.steps.length === 0
        : v.steps.join() === steps.join()),
  )
const count = z.int().nonnegative()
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
  receipt: z.object({
    bones: count.optional(),
    vertices: count.optional(),
    triangles: count.optional(),
    weight_error: z.number().nonnegative().optional(),
    elbow_vertices: count.optional(),
    elbow_radius: z.number().nonnegative().optional(),
    frames: frames.optional(),
    cached: count.optional(),
    completed: frames.optional(),
    produced: count.optional(),
    cpu_ms: count.optional(),
    passes: z
      .array(z.object({ done: frames, produced: count.max(32), cpu_ms: count }))
      .min(1)
      .max(8)
      .optional(),
    width: count.optional(),
    height: count.optional(),
    joints: count.optional(),
    channels: count.optional(),
    cameras: count.optional(),
  }),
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
const previewRig =
  '85d32a80cdf3f35c09e657d19e76a9ea401c34b8bf18ff30e8775915b2dbfeef'
export const stageAPI = {
  async catalog(pid: string, signal?: AbortSignal) {
    return studioValue(
      options,
      await apiClient.get<unknown>(projectPath(pid) + '/performance', {
        ...studioConfig,
        signal,
      }),
    )
  },
  async model(pid: string, asset: string | undefined, signal?: AbortSignal) {
    // A registered rig must succeed by its own digest, even if the sample is available.
    const sample = asset === undefined
    const path = sample
      ? '/samples/lan/1/model'
      : '/performance/rigs/' + hash.parse(asset)
    const glb = await studioBlob(
      projectPath(pid) + path,
      ['model/gltf-binary'],
      sample ? 4_239_092 : 64 * 1024 ** 2,
      signal,
    )
    if (!(await matchesChecksum(glb, asset ?? previewRig)))
      throw new Error('performance_asset_changed')
    return glb.arrayBuffer()
  },
}
