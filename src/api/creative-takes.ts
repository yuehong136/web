import { z } from 'zod'
import { studioId as id } from '@/api/creative-script'
import type { ActingScore, Bake } from '@/api/creative-stage'
import type { Channel, PerformanceTake } from '@/api/creative-performance'

const hash = z.string().regex(/^[0-9a-f]{64}$/)
export const sides = ['A', 'B'] as const
export type Side = (typeof sides)[number]
export type Footing = 'source' | 'new'
// Authored movement, or two samples of the walking model on this machine.
export type TakeSource = 'sequence' | 'locomotion'
// Two ordinary proposals of one shot. The first receipt also holds the choice.
export const groupSchema = z.object({
  id,
  key: z.enum(sides),
  label: z.string().min(1).max(24),
  feet: z.object({ origin: z.enum(['source', 'new']), digest: hash }),
  choice: z.object({ job_id: id, approval: hash }).optional(),
})
// The saved version records which take a shot came from.
export const adoptedSchema = z.array(
  z.object({
    clip_id: id,
    job_id: id,
    group: id,
    key: z.enum(sides),
    label: z.string().min(1).max(24),
  }),
)
export type Acting = {
  label: string
  note: string
  strength: number
  // How far this take leans from the movement both share.
  accents: { control: Channel; frame: number; by: number }[]
}
export type Takes = Pick<Bake, 'revision_id' | 'clip_id' | 'asset' | 'pin'> & {
  source: PerformanceTake
  intent: TakeSource
  feet: Footing
  move: Pick<
    ActingScore,
    'action' | 'travel_cm' | 'beat' | 'lead' | 'facing'
  > & { touch?: number }
  versions: [Acting, Acting]
}
