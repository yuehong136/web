import { z } from 'zod'
import { studioId as id } from '@/api/creative-document'

const int = z.number().int().nonnegative()
const coord = int.max(1000)
export const cameraPoint = z
  .object({
    at: int.max(10000),
    x: coord,
    y: coord,
    zoom: int.min(100).max(250),
  })
  .strict()

export function sameFraming(
  a: z.infer<typeof cameraPoint>,
  b: z.infer<typeof cameraPoint>,
) {
  return a.x === b.x && a.y === b.y && a.zoom === b.zoom
}

export const cameraRecipe = z
  .object({
    tool: z.literal('camera/1'),
    hold: z
      .object({ edge: z.enum(['start', 'end']), frames: int.min(2).max(287) })
      .strict()
      .optional(),
    points: z
      .array(cameraPoint)
      .min(2)
      .max(8)
      .refine(
        (points) =>
          points[0]?.at === 0 &&
          points.at(-1)?.at === 10000 &&
          points.every((p, i) => !i || p.at > points[i - 1].at),
      ),
  })
  .strict()
  .refine(({ points, hold }) => {
    if (!hold) return true
    const i = hold.edge === 'start' ? 0 : points.length - 2
    return points.length >= 3 && sameFraming(points[i], points[i + 1])
  })
const line = z
  .string()
  .refine((v) =>
    Array.from(v).every(
      (c) => c === '\n' || (c.charCodeAt(0) >= 32 && c.charCodeAt(0) !== 127),
    ),
  )
const patterns = z
  .array(
    z
      .string()
      .min(6)
      .max(120)
      .pipe(line)
      .refine((v) => {
        const rest = v.replace('{text}', '')
        return rest !== v && !/[{}]/.test(rest) && v.split('\n').length <= 11
      }),
  )
  .min(1)
  .max(4)
  .refine((v) => new Set(v).size === v.length)
export const guidedTool = z.enum(['choreo/1', 'ideas/1', 'look/1', 'animate/1'])
const recipe = z.union([
  cameraRecipe,
  z.object({ tool: z.literal('title/1'), patterns }).strict(),
  z
    .object({ tool: guidedTool, guide: z.string().trim().max(480).pipe(line) })
    .strict(),
])
export const skillPackage = z
  .object({
    schema_version: z.literal('cairvo-skill/1'),
    title: z
      .string()
      .trim()
      .min(1)
      .max(80)
      .pipe(line)
      .refine((s) => !s.includes('\n')),
    recipe,
  })
  .strict()
export const builtin = z.enum([
  'push',
  'drift',
  'reveal',
  'cover',
  'choreo',
  'variations',
  'relight',
  'animate',
])
const source = z.union([id, builtin])
export const skillControls = z
  .object({
    strength: int.max(150),
    mirror: z.boolean(),
    reverse: z.boolean(),
  })
  .strict()
export const skillRef = z.object({ source, controls: skillControls }).strict()
export const invocation = skillRef.extend({
  value: z.string().max(1200).pipe(line),
})
export const skillStamp = z.object({
  id: source,
  series_id: id.nullable(),
  number: int.positive(),
  title: z.string().nullable(),
  tool: z.union([guidedTool, z.literal('title/1'), z.literal('camera/1')]),
})
const binding = z.object({
  id,
  provider: z.string(),
  name: z.string(),
  instance: z.string(),
})
export const skillCard = z.object({
  id,
  series_id: id,
  number: int.positive(),
  mine: z.boolean(),
  visibility: z.enum(['private', 'team', 'retired']),
  package: skillPackage,
  binding: binding.nullable(),
  created_at: z.string().datetime({ offset: true }),
})
export const skillStats = z.record(
  source,
  z.object({
    completed: int.positive(),
    projects: int.positive(),
    last: z.string().datetime({ offset: true }),
  }),
)
export const skillShelf = z.object({
  items: z.array(skillCard).max(60),
  builtins: z.partialRecord(builtin, recipe),
  evidence: skillStats,
  next: id.nullable(),
  can_share: z.boolean(),
  needs_binding: z.array(id),
})
export const skillHistory = z.object({
  items: z.array(skillCard).max(30),
  evidence: skillStats,
  next: int.positive().nullable(),
})
export const edition = z
  .object({
    package: skillPackage,
    visibility: z.enum(['private', 'team']),
    model_id: id.nullable(),
  })
  .strict()
  .refine((v) => 'guide' in v.package.recipe === !!v.model_id)
export const skillSource = z
  .object({
    latest: skillCard,
    selected: skillCard,
    evidence: skillStats,
  })
  .refine(
    ({ latest, selected, evidence }) =>
      latest.series_id === selected.series_id &&
      latest.mine === selected.mine &&
      latest.number >= selected.number &&
      (latest.id === selected.id) === (latest.number === selected.number) &&
      (latest.mine ||
        (latest.id === selected.id &&
          latest.visibility === 'team' &&
          selected.visibility === 'team' &&
          !latest.binding &&
          !selected.binding)) &&
      Object.keys(evidence).every((id) => id === selected.id),
  )
export type SkillStamp = z.infer<typeof skillStamp>
export type SkillSource = z.infer<typeof skillSource>
export type SkillPackage = z.infer<typeof skillPackage>
export type SkillRecipe = SkillPackage['recipe']
export type SkillCamera = z.infer<typeof cameraRecipe>
export type SkillControls = z.infer<typeof skillControls>
export type SkillEdition = z.infer<typeof edition>
export type SkillCard = z.infer<typeof skillCard>
export type SkillBuiltin = z.infer<typeof builtin>
export type SkillStats = z.infer<typeof skillStats>[string]
export type SkillInvocation = z.infer<typeof invocation>
export type SkillRequest = {
  crop?: number
  revision_id: string
  target_id: string
  model_id: string | null
  language: 'zh' | 'en'
  start: number
  end: number
  frame: number
  skill: SkillInvocation
}

// These saved recipes run on the destination's own content, without a provider.
export function isPortableRecipe(card: SkillCard) {
  const { tool } = card.package.recipe
  return (
    card.mine &&
    !card.binding &&
    card.visibility !== 'retired' &&
    (tool === 'camera/1' || tool === 'title/1')
  )
}
