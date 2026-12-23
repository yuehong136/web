import { z } from 'zod'

export const actions = [
  'approach',
  'collect',
  'cross',
  'walk',
  'bow',
  'salute',
  'offer',
  'guard',
] as const
export const cueSchema = z
  .strictObject({
    action: z.enum(actions),
    touch: z.int().min(2).max(135).optional(),
  })
  .refine(
    (c) =>
      c.touch === undefined || c.action === 'collect' || c.action === 'cross',
  )

const tick = z.int().min(0).max(144)
const mm = z.int().min(-2500).max(2500)
const plant = z
  .strictObject({
    start: tick,
    end: tick,
    x: mm,
    z: mm,
    yaw: z.int().min(-150).max(150),
  })
  .refine((p) => p.end > p.start)
const row = z
  .array(plant)
  .min(1)
  .max(10)
  .refine(
    (entries) =>
      entries[0]?.start === 0 &&
      entries.every((b, i) => {
        const a = entries[i - 1]
        return (
          !a ||
          (b.start - a.end >= 2 &&
            (b.x - a.x) ** 2 + (b.z - a.z) ** 2 <= 1200 ** 2 &&
            Math.abs(b.yaw - a.yaw) <= 120)
        )
      }),
  )
const floor = z
  .strictObject({ L: row, R: row, clearance: z.int().min(15).max(180) })
  .refine((g) => {
    const end = g.L.at(-1)?.end
    if (!end || end !== g.R.at(-1)?.end) return false
    const plants = g.L.concat(g.R)
    for (let f = 0; f < end; f++)
      if (!plants.some((p) => p.start <= f && f < p.end)) return false
    return true
  })
const grasp = z
  .strictObject({
    side: z.enum(['L', 'R']),
    x: mm,
    y: z.int().min(600).max(1900),
    z: mm,
    start: tick,
    touch: tick,
    lift: tick,
    end: tick,
  })
  .refine(
    (g) =>
      (g.start === g.end && g.start === g.touch && g.touch === g.lift) ||
      (g.start < g.touch && g.touch < g.lift && g.lift < g.end),
  )
const clock = z
  .strictObject({ span: tick, ticks: z.array(tick).min(1).max(144) })
  .refine(({ span, ticks }) =>
    ticks.every((n, i) => n < span && (!i || n >= ticks[i - 1])),
  )
export const contactSchema = z
  .strictObject({
    version: z.literal('contacts/1'),
    floor: floor.optional(),
    grasp: grasp.optional(),
    clock: clock.optional(),
  })
  .refine((c) => !!(c.floor || c.grasp))
export type Contacts = z.infer<typeof contactSchema>
export type FootPlant = z.infer<typeof plant>
export type Grip = z.infer<typeof grasp>
export type ContactSide = Grip['side']
export type MotionIntent = 'sequence' | 'retime' | 'locomotion'
export function validContacts(
  contacts: Contacts | undefined,
  frames: number,
  prop: string,
) {
  if (!contacts) return true
  const { floor, grasp: g, clock } = contacts
  if (clock && clock.ticks.length !== frames) return false
  const span = clock?.span ?? frames
  if (frames > 144 || (floor && floor.L.at(-1)?.end !== span)) return false
  return (
    !g ||
    ((g.side === 'L' ? 'left' : 'right') === prop &&
      (g.start === g.end ? g.end === 0 || g.end === span : g.end < span))
  )
}

export function contactTime(c: Contacts, f: number) {
  if (!c.clock) return f
  const { ticks } = c.clock
  const i = Math.max(0, Math.min(ticks.length - 1, Math.floor(f)))
  return ticks[i] + ((ticks[i + 1] ?? ticks[i]) - ticks[i]) * (f - i)
}

// Never reinterpret a cropped mid-swing frame as a fresh touchdown.
export function contactCut(
  c: Contacts | undefined,
  source: number,
  frames: number,
  index: (i: number) => number,
) {
  if (!c) return {}
  if (frames > 144) return { contacts: c }
  const ticks = Array.from({ length: frames }, (_, i) =>
    contactTime(c, Math.max(0, Math.min(source - 1, index(i)))),
  )
  return { contacts: { ...c, clock: { span: c.clock?.span ?? source, ticks } } }
}
