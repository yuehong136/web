import { z } from 'zod'
import { studioId as id } from '@/api/creative-script'
import type { ActingCue, ActingScore, Bake } from '@/api/creative-stage'
import type { Channel, PerformanceTake } from '@/api/creative-performance'

const hash = z.string().regex(/^[0-9a-f]{64}$/)
export const sides = ['A', 'B'] as const
export type Side = (typeof sides)[number]
export type Footing = 'source' | 'new'
// Authored movement, or two samples of the walking model on this machine.
export type TakeSource = 'sequence' | 'locomotion'
// Two ordinary proposals of one shot. The first receipt also holds the choice.
// Asked for in one sentence, `answered: false` says that the name and the
// footsteps only hold a place. Such a take does not exist yet, or never will.
export const groupSchema = z.object({
  id,
  key: z.enum(sides),
  label: z.string().min(1).max(24),
  feet: z.object({ origin: z.enum(['source', 'new']), digest: hash }),
  answered: z.literal(false).optional(),
  choice: z.object({ job_id: id, approval: hash }).optional(),
})
export const isAnswered = (group: z.infer<typeof groupSchema>) =>
  group.answered !== false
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
  // When the eyes find the prop. Without it they arrive with the body.
  gaze?: 'early' | 'late'
}
export type TakesOrder = Pick<
  Bake,
  'revision_id' | 'clip_id' | 'asset' | 'pin'
> & {
  source: PerformanceTake
  intent: TakeSource
  feet: Footing
}
// One sentence and one paid call. The answer decides the rest.
export type AskedTakes = TakesOrder & {
  alternatives: Bake['pin'][]
  model_id: string
  goal: string
  language: 'zh' | 'en'
  cue?: ActingCue
  confirm_one_call: true
}
export type GivenTakes = TakesOrder & {
  move: Pick<
    ActingScore,
    'action' | 'travel_cm' | 'beat' | 'lead' | 'facing' | 'arrive'
  > & { touch?: number }
  versions: [Acting, Acting]
}
export type Takes = GivenTakes | AskedTakes
