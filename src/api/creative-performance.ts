import { z } from 'zod'
import {
  contactSchema,
  validContacts,
  cueSchema,
} from '@/api/creative-contacts'
import type { Format } from '@/api/creative-document'

// Keep these physical controls in sync with api/media/studio_blocking.py.
// [minimum, maximum, rest]. Angles in degrees, translations in cm, lens in mm.
export const controls = {
  turn: [-180, 180, 0],
  shift: [-180, 180, 0],
  depth: [-180, 180, 0],
  rise: [-40, 60, 0],
  bow: [-38, 50, 0],
  lean: [-36, 36, 0],
  twist: [-65, 65, 0],
  look: [-75, 75, 0],
  nod: [-44, 46, 0],
  tilt: [-34, 34, 0],
  pony: [-48, 48, 0],
  silk: [-50, 50, 0],
  orb: [-360, 360, 0],
  float: [-6, 36, 0],
  orbX: [-45, 45, 0],
  orbZ: [-45, 45, 0],
  clavicleL: [-12, 18, 0],
  liftL: [-42, 163, 0],
  openL: [-8, 142, 9],
  swivelL: [-85, 90, 0],
  bendL: [0, 145, 10],
  rollL: [-100, 100, 0],
  wristL: [-70, 70, 0],
  gripL: [0, 100, 24],
  strideL: [-38, 103, 0],
  stanceL: [-14, 62, 4],
  kneeL: [0, 132, 4],
  heelL: [-38, 45, 0],
  clavicleR: [-12, 18, 0],
  liftR: [-42, 163, 0],
  openR: [-8, 142, 9],
  swivelR: [-85, 90, 0],
  bendR: [0, 145, 10],
  rollR: [-100, 100, 0],
  wristR: [-70, 70, 0],
  gripR: [0, 100, 24],
  strideR: [-38, 103, 0],
  stanceR: [-14, 62, 4],
  kneeR: [0, 132, 4],
  heelR: [-38, 45, 0],
  orbit: [-180, 180, 12],
  elevation: [-35, 75, 5],
  distance: [45, 980, 310],
  target: [15, 245, 106],
  pan: [-180, 180, 0],
  lens: [18, 105, 48],
  bank: [-35, 35, 0],
  sun: [-180, 180, 37],
  power: [10, 250, 100],
  edge: [0, 240, 100],
} as const
export const joints = [
  'Hips',
  'Spine2',
  'Neck',
  'Head',
  'LeftShoulder',
  'LeftArm',
  'LeftForeArm',
  'LeftHand',
  'LeftUpLeg',
  'LeftLeg',
  'LeftFoot',
  'RightShoulder',
  'RightArm',
  'RightForeArm',
  'RightHand',
  'RightUpLeg',
  'RightLeg',
  'RightFoot',
  'Pony',
  'Scarf',
] as const

export type Joint = (typeof joints)[number]
export type Channel = keyof typeof controls
export const channels = Object.keys(controls) as Channel[]
export const views = [
  'orbit',
  'elevation',
  'distance',
  'target',
  'pan',
  'lens',
  'bank',
] as const
export const lights = ['sun', 'power', 'edge'] as const
export const action = channels.filter(
  (c) => ![...views, ...lights].some((l) => l === c),
)
export const ranges = {
  action,
  camera: views,
  light: lights,
  scene: channels,
} as const
export type MotionScope = keyof typeof ranges
const channel = z.enum(channels)
const scope = z.enum(['action', 'camera', 'light', 'scene'])
const n = (lo: number, hi: number) => z.int().min(lo).max(hi)
const bind = z.strictObject({
  x: n(-30, 30),
  y: n(-30, 30),
  z: n(-30, 30),
  influence: n(-80, 80),
})
const cue = z.strictObject({
  frame: n(0, 43199),
  value: z.int(),
  ease: z.enum(['smooth', 'linear', 'hold']),
})
const tracks = z.partialRecord(channel, z.array(cue).min(1).max(120))
export type Tracks = z.infer<typeof tracks>
export type Keyframe = z.infer<typeof cue>
export type Binding = z.infer<typeof bind>
export function validTracks(m: Tracks, frames: number, limit = 512) {
  let count = 0
  for (const control of channels) {
    const keys = m[control]
    if (!keys) continue
    count += keys.length
    if (count > limit || keys.length > 120 || !keys.length) return false
    const [lo, hi] = controls[control]
    let last = -1
    for (const key of keys) {
      if (
        key.frame <= last ||
        key.frame >= frames ||
        key.value < lo ||
        key.value > hi
      )
        return false
      last = key.frame
    }
  }
  return true
}
const windowFields = { start: n(0, 43199), end: n(1, 43200) }
const windowSchema = z.strictObject(windowFields).refine((w) => w.start < w.end)
export type MotionWindow = z.infer<typeof windowSchema>
const pickupSchema = z
  .strictObject({ ...windowFields, tracks })
  .refine(
    (p) =>
      p.start < p.end &&
      Object.keys(p.tracks).length > 0 &&
      validTracks(p.tracks, p.end) &&
      Object.values(p.tracks).every((keys) => keys[0].frame >= p.start),
  )
export type Pickup = z.infer<typeof pickupSchema>

// One project picture on one part of the figure. Percentages follow glTF's metallic-roughness material.
export const partName = z.string().regex(/^[A-Za-z][A-Za-z0-9_]{0,47}$/)
const surface = z.strictObject({
  part: partName,
  image: z.string().regex(/^[a-f0-9]{32}$/),
  metallic: n(0, 100).optional(),
  roughness: n(0, 100).optional(),
})
export type SurfacePicture = z.infer<typeof surface>

export const performanceSchema = z
  .strictObject({
    version: z.literal('performance/1'),
    rig: z.string().regex(/^[a-z][a-z0-9-]{0,47}\/[1-9][0-9]{0,5}$/),
    frames: n(1, 43200),
    look: z.strictObject({
      palette: z.enum(['jade', 'ivory', 'plum']),
      scarf: z.boolean(),
      armor: z.boolean(),
      height: n(90, 112),
      shoulders: n(84, 116),
      face: n(88, 112),
      hair: n(60, 130),
      surfaces: z
        .array(surface)
        .min(1)
        .max(8)
        .refine((v) => new Set(v.map((s) => s.part)).size === v.length)
        .optional(),
    }),
    set: z.enum(['terrace', 'cyclorama', 'eclipse']),
    prop: z.enum(['left', 'right', 'free', 'off']),
    bind: z.partialRecord(z.enum(joints), bind),
    pins: z
      .array(channel)
      .max(channels.length)
      .refine((v) => new Set(v).size === v.length),
    tracks,
    pickups: z.array(pickupSchema).min(1).max(24).optional(),
    contacts: contactSchema.optional(),
  })
  .refine((v) => {
    if (!validContacts(v.contacts, v.frames, v.prop)) return false
    let left = 512
    const list = v.pickups ?? []
    for (const [i, p] of list.entries()) {
      if (
        p.end > v.frames ||
        list
          .slice(0, i)
          .some(
            (prev) =>
              (p.start === prev.start && p.end === prev.end) ||
              (p.start < prev.end &&
                prev.start < p.end &&
                channels.some((k) => prev.tracks[k] && p.tracks[k])),
          )
      )
        return false
      left -= Object.values(p.tracks).reduce((n, v) => n + v.length, 0)
    }
    return left >= 0 && validTracks(v.tracks, v.frames, left)
  })

export type PerformanceTake = z.infer<typeof performanceSchema>
export const movementSchema = z
  .strictObject({
    id: z.string().regex(/^[a-f0-9]{32}$/),
    name: z
      .string()
      .trim()
      .min(1)
      .max(120)
      .refine((s) => [...s].every((c) => c.charCodeAt(0) > 31)),
    rig: performanceSchema.shape.rig,
    frames: n(1, 144),
    height: n(90, 112),
    tracks,
    pickups: performanceSchema.shape.pickups,
    contacts: contactSchema.optional(),
  })
  .refine((m) => {
    const all = [m.tracks, ...(m.pickups?.map((p) => p.tracks) ?? [])].flatMap(
      (t) => Object.keys(t),
    )
    return (
      (all.length > 0 || !!m.contacts) &&
      all.every((key) => action.some((k) => k === key)) &&
      performanceSchema.safeParse({
        version: 'performance/1',
        rig: m.rig,
        frames: m.frames,
        tracks: m.tracks,
        pickups: m.pickups,
        contacts: m.contacts,
        look: {
          palette: 'jade',
          scarf: true,
          armor: true,
          height: m.height,
          shoulders: 100,
          face: 100,
          hair: 100,
        },
        set: 'terrace',
        prop: m.contacts?.grasp?.side === 'R' ? 'right' : 'left',
        bind: {},
        pins: [],
      }).success
    )
  })
export type Movement = z.infer<typeof movementSchema>
export const shelfSchema = z
  .array(movementSchema)
  .min(1)
  .max(32)
  .refine(
    (arr) =>
      new Set(arr.map((m) => m.id)).size === arr.length &&
      arr.reduce(
        (total, m) =>
          total +
          [m.tracks, ...(m.pickups?.map((p) => p.tracks) ?? [])].reduce(
            (sum, t) =>
              sum + Object.values(t).reduce((n, row) => n + row.length, 0),
            0,
          ),
        0,
      ) <= 6000,
  )
export type Dolly = { format: Format; minimum_cm: number[] }
const fitSchema = z
  .strictObject({
    frames: z.number().int().min(3).max(144),
    under: z.number().int().min(0).max(144),
    lift_cm: z.number().int().min(0).max(935),
    peak_cm: z.number().int().min(45).max(980),
  })
  .refine((f) => f.under <= f.frames)
export const motionSchema = z
  .strictObject({
    scope,
    cue: cueSchema.optional(),
    intent: z.enum(['sequence', 'retime', 'locomotion']).optional(),
    window: windowSchema.optional(),
    channels: z.array(channel).min(1).max(channels.length).optional(),
    base: z.string().regex(/^[0-9a-f]{64}$/),
    patch: z
      .strictObject({
        scope,
        note: z.string().min(1).max(360),
        window: windowSchema.optional(),
        fit: fitSchema.optional(),
        contacts: contactSchema.optional(),
        tracks,
      })
      .nullable(),
  })
  .refine(
    ({ cue, scope, window, intent, patch }) =>
      !cue ||
      (scope === 'action' &&
        !window &&
        (intent === 'sequence' ||
          (intent === 'locomotion' &&
            ['approach', 'cross', 'walk'].includes(cue.action))) &&
        (!patch ||
          cue.touch === undefined ||
          patch.contacts?.grasp?.touch === cue.touch)),
  )
  .refine(
    ({ scope, patch, window, channels, intent }) =>
      !patch ||
      (patch.scope === scope &&
        (!intent ||
          (scope === 'action' &&
            !patch.fit &&
            ((intent === 'retime' &&
              window &&
              patch.contacts?.grasp &&
              !patch.contacts.clock) ||
              (intent === 'sequence' && !window) ||
              (intent === 'locomotion' &&
                !window &&
                !!patch.contacts?.floor)))) &&
        (!patch.contacts || !!intent) &&
        (!patch.fit ||
          (scope === 'camera' &&
            channels?.length === 1 &&
            channels[0] === 'distance' &&
            (!window || window.end - window.start === patch.fit.frames))) &&
        patch.window?.start === window?.start &&
        patch.window?.end === window?.end &&
        (!window ||
          Object.values(patch.tracks).every((keys) =>
            keys.every((k) => k.frame >= window.start && k.frame < window.end),
          )) &&
        (!channels ||
          Object.keys(patch.tracks).every((k) =>
            channels.some((c) => k === c),
          )) &&
        Object.keys(patch.tracks).length > 0 &&
        Object.keys(patch.tracks).every((key) =>
          ranges[scope].some((c) => c === key),
        ) &&
        validTracks(patch.tracks, 43200, intent ? 512 : 32)),
  )
export type MotionReceipt = z.infer<typeof motionSchema>
