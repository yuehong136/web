import { z } from 'zod'
import { cameraRecipe, skillPackage } from '@/api/creative-recipes'

const id = z.string().regex(/^[0-9a-f]{32}$/)
const studio = z.enum(['push', 'drift', 'reveal', 'cover'])
const provider = z.enum(['core', 'assets', 'studio', 'knowledge'])
const host = z.enum(['agent', 'chat', 'studio'])
const address = {
  provider,
  space_id: z.union([id, z.literal('builtin')]),
  skill_id: z.union([id, studio]),
}
function validAddress(a: {
  provider: string
  space_id: string
  skill_id: string
}) {
  return a.space_id === 'builtin'
    ? a.provider === 'studio' && studio.safeParse(a.skill_id).success
    : a.skill_id.length === 32
}
export const methodAddress = z.strictObject(address).refine(validAddress)
const version = z.string().min(1).max(128)
export const compiledNode = z.string().regex(/^[0-9a-f]{16}(?:[0-9a-f]{16})?$/)
export const pin = z
  .strictObject({
    ...address,
    version_id: z.union([id, studio]),
    version,
    digest: z.string().regex(/^[0-9a-f]{64}$/),
  })
  .refine(
    (p) =>
      validAddress(p) &&
      (p.provider === 'studio'
        ? p.version_id === p.skill_id
        : p.version_id.length === 32),
  )

const path = z
  .string()
  .max(512)
  .regex(/^references\/.+\.(md|txt|csv|json)$/i)
  .refine(
    (p) =>
      p.startsWith('references/') &&
      !p.includes('\\') &&
      p.split('/').every((k) => k && k !== '.' && k !== '..'),
  )
const files = z
  .array(path)
  .max(3)
  .refine((xs) => xs.length === new Set(xs).size)
export const methodUse = z
  .strictObject({ pin, files, implicit: z.boolean() })
  .refine((x) =>
    x.pin.provider === 'knowledge'
      ? !x.files.length && !x.implicit
      : x.pin.provider !== 'studio' || !x.files.length,
  )
export const uses = z
  .array(methodUse)
  .min(1)
  .max(4)
  .refine((xs) => new Set(xs.map((x) => methodKey(x.pin))).size === xs.length)
export const methodScope = z.strictObject({ host, uses })
const name = z.string().min(1)
const text = z.string().max(16384)
export const methodContext = z.union([
  z.strictObject({
    name,
    version,
    operation: z.union([cameraRecipe, skillPackage.shape.recipe.options[1]]),
  }),
  z.strictObject({
    name,
    version,
    instructions: text,
    references: z.array(z.strictObject({ path, text })).max(3),
  }),
])
export const methodOptions = z.strictObject({
  enabled: z.boolean(),
  activation: z.boolean(),
  suggest: z.boolean(),
  studio: z.boolean(),
  knowledge: z.boolean().optional(),
  spaces: z.array(
    z.strictObject({
      id,
      name,
      provider: z.enum(['assets', 'core', 'knowledge']),
    }),
  ),
})
export const methodSearch = z
  .strictObject({
    host,
    provider,
    space_id: id.optional(),
    query: z.string().max(256),
    implicit: z.boolean(),
    offset: z.number().int().min(0).max(10000),
  })
  .refine(
    (s) =>
      (!s.implicit || !!s.query.trim()) &&
      (s.provider !== 'core' || !!s.space_id) &&
      (s.provider !== 'knowledge' || (!!s.space_id && !s.implicit)) &&
      (s.provider !== 'studio' || !s.space_id),
  )
export const methodHits = z.strictObject({
  items: z.array(
    z.strictObject({
      address: methodAddress,
      space: z.string(),
      name,
      description: z.string(),
      version: version.nullable(),
      tool: z.string().nullable(),
    }),
  ),
  next: z.number().int().positive().max(10000).nullable(),
})
export const methodRequest = z
  .strictObject({
    host,
    address: methodAddress,
    expected: pin.optional(),
    files,
    implicit: z.boolean(),
  })
  .refine(
    (s) =>
      s.address.provider !== 'knowledge' || (!s.files.length && !s.implicit),
  )
export const methodPreview = z
  .strictObject({
    host,
    pin,
    name,
    description: z.string(),
    automatic: z.boolean(),
    compiled_node: compiledNode.optional(),
    can_render: z.boolean(),
    context: methodContext,
    resources: z.array(
      z.strictObject({
        path: z.string(),
        size: z.number().int().nonnegative(),
        readable: z.boolean(),
      }),
    ),
  })
  .refine(
    (p) =>
      p.context.name === p.name &&
      (p.pin.provider === 'knowledge'
        ? !!p.compiled_node &&
          !p.automatic &&
          p.resources.length === 1 &&
          p.resources[0].path === 'SKILL.md' &&
          !p.resources[0].readable &&
          'instructions' in p.context &&
          p.context.references.length === 0
        : !p.compiled_node) &&
      p.can_render === (p.pin.provider === 'studio'),
  )
export type MethodAddress = z.infer<typeof methodAddress>
export type MethodHost = z.infer<typeof host>
export type MethodUse = z.infer<typeof methodUse>
export type MethodContext = z.infer<typeof methodContext>
export type MethodOptions = z.infer<typeof methodOptions>
export type MethodHit = z.infer<typeof methodHits>['items'][number]
export type MethodSearch = z.infer<typeof methodSearch>
export type MethodRequest = z.infer<typeof methodRequest>
export type MethodPreview = z.infer<typeof methodPreview>

export function methodKey(p: MethodAddress) {
  return [p.provider, p.space_id, p.skill_id].join('/')
}
export function addressOf({
  provider,
  space_id,
  skill_id,
}: MethodAddress): MethodAddress {
  return { provider, space_id, skill_id }
}
export function matchesMethods(
  selection: MethodUse[] | undefined,
  shown: MethodContext[] | undefined,
) {
  if (!selection || !shown) return !selection && !shown
  return (
    selection.length === shown.length &&
    selection.every(({ pin, files }, i) => {
      const c = shown[i]
      return (
        c.version === pin.version &&
        ('operation' in c
          ? pin.provider === 'studio' && files.length === 0
          : pin.provider !== 'studio' &&
            c.references.length === files.length &&
            c.references.every((r, j) => r.path === files[j]))
      )
    })
  )
}
