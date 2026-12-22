import { z } from 'zod'
import isEqual from 'lodash/isEqual'
import { apiClient, APIError } from '@/api/client'
import { API_BASE_URL } from '@/constants'
import { compiledNode, pin } from '@/api/skill-use-contract'
import { skillResponse } from '@/api/skill-response'

const id = z.string().regex(/^[a-f0-9]{32}$/)
const hash = z.string().regex(/^[a-f0-9]{64}$/)
const short = z
  .string()
  .trim()
  .min(1)
  .max(96)
  .refine((v) => !/[\r\n\t]/.test(v))
const text = z.string().trim().min(1).max(480)
const fragment = z.strictObject({
  document: id,
  chunk: z.string().regex(/^[a-zA-Z0-9_.:-]{1,128}$/),
  digest: hash,
})
const citation = z.strictObject({
  source: fragment,
  excerpt: z.string().min(1).max(3600),
  truncated: z.boolean(),
})
const check = z
  .strictObject({
    instruction: text,
    kind: z.enum([
      'max_chars',
      'max_lines',
      'include',
      'exclude',
      'private_exclude',
    ]),
    value: short,
    source: fragment,
    basis: z.enum(['direct', 'interpretation']),
  })
  .refine(
    (r) =>
      !r.kind.startsWith('max_') ||
      (/^\d+$/.test(r.value) && Number(r.value) > 0 && Number(r.value) <= 480),
  )
export const compiledDraft = z.strictObject({
  title: short,
  trigger: short,
  exclude: short,
  inputs: text,
  deliverable: text,
  checks: z.array(check).min(1).max(6),
  eligible: text,
  unrelated: text,
  example: text,
})
const examples = z
  .strictObject({
    positive: z.boolean(),
    negative: z.boolean(),
    checks: z.array(z.boolean()).min(1).max(6),
    passed: z.boolean(),
  })
  .refine(
    (v) => v.passed === (v.positive && v.negative && v.checks.every(Boolean)),
  )
const metadata = {
  version: z.number().int().positive().nullable(),
  version_id: id.nullable(),
  build: id,
  proof: hash,
}
const readable = z
  .strictObject({
    ...metadata,
    status: z.enum(['current', 'outdated']),
    draft: compiledDraft,
    examples,
    citations: z.array(citation).min(1).max(6),
    changed: z.array(z.number().int().nonnegative()).max(6),
    instructions: z.string().min(1).max(16384),
    pin: pin.nullable(),
  })
  .refine((v) => {
    const rules = v.draft.checks
    if (
      rules.length !== v.citations.length ||
      rules.length !== v.examples.checks.length ||
      v.changed.some((i) => i >= rules.length) ||
      new Set(v.changed).size !== v.changed.length
    )
      return false
    if (v.status === 'current' && v.changed.length) return false
    return rules.every(({ source: s }, i) => {
      const c = v.citations[i].source
      return (
        c.document === s.document &&
        c.chunk === s.chunk &&
        (s.digest !== c.digest) === v.changed.includes(i)
      )
    })
  })
const entry = z
  .union([
    readable,
    z.strictObject({
      ...metadata,
      status: z.enum(['outdated', 'unavailable']),
    }),
  ])
  .nullable()
export const compiledDesk = z
  .strictObject({
    source: z.strictObject({
      id: compiledNode,
      label: z.string().min(1),
      dataset_id: id,
      build: id,
      source: hash,
      current: z.boolean(),
      documents: z
        .array(z.strictObject({ id, name: z.string().min(1) }))
        .min(1),
    }),
    head: hash,
    edition: z.number().int().nonnegative(),
    active: entry,
    trial: entry,
  })
  .refine(({ source, active, trial, edition }) => {
    if (active && (!active.version_id || active.version !== edition))
      return false
    if (trial && (trial.version_id || trial.version)) return false
    const ids = new Set(source.documents.map((d) => d.id))
    if (ids.size !== source.documents.length) return false
    for (const item of [active, trial]) {
      if (!item || !('draft' in item)) continue
      if (
        !source.current ||
        item.citations.some((c) => !ids.has(c.source.document))
      )
        return false
      if (item.status === 'current' && item.build !== source.build) return false
      const v = item.pin
      if (item === active && item.status === 'current') {
        if (
          !v ||
          !item.examples.passed ||
          v.provider !== 'knowledge' ||
          v.space_id !== source.dataset_id ||
          v.version !== String(item.version) ||
          v.version_id !== item.version_id ||
          v.digest !== item.proof
        )
          return false
      } else if (v) return false
    }
    return true
  })

export type MethodDraft = z.infer<typeof compiledDraft>
export type MethodCitation = z.infer<typeof citation>
export type CompiledDesk = z.infer<typeof compiledDesk>
export type MethodEntry = z.infer<typeof readable>
export type MethodOrigin = { dataset: string; node: string }
const scope = z.strictObject({ dataset: id, node: compiledNode })
function endpoint(origin: MethodOrigin) {
  const o = scope.parse(origin)
  return `/v1/datasets/${o.dataset}/compiled-methods/${o.node}`
}
function config<T>(schema: z.ZodType<T>, signal?: AbortSignal) {
  return {
    baseURL: API_BASE_URL + '/api',
    readResponse: skillResponse(schema),
    signal,
  }
}
export type MethodChange =
  | { action: 'rehearse'; head: string; source: string; draft: MethodDraft }
  | { action: 'publish'; head: string; trial: string; confirmed: true }
  | { action: 'withdraw'; head: string; version_id: string }

const mutation = z.discriminatedUnion('action', [
  z.strictObject({
    action: z.literal('rehearse'),
    head: hash,
    source: hash,
    draft: compiledDraft,
  }),
  z.strictObject({
    action: z.literal('publish'),
    head: hash,
    trial: hash,
    confirmed: z.literal(true),
  }),
  z.strictObject({ action: z.literal('withdraw'), head: hash, version_id: id }),
])
function verify(valid: boolean) {
  if (!valid)
    throw new APIError(
      502,
      'INVALID_SKILL_RESPONSE',
      'Unexpected method response',
    )
}
const fragments = z.strictObject({
  source: hash,
  items: z.array(citation).max(8),
  more: z.boolean(),
})
function checked(o: MethodOrigin, d: CompiledDesk) {
  verify(d.source.id === o.node && d.source.dataset_id === o.dataset)
  return d
}

export const compiledMethods = {
  async get(o: MethodOrigin, signal?: AbortSignal) {
    return checked(
      o,
      await apiClient.get<CompiledDesk>(
        endpoint(o),
        config(compiledDesk, signal),
      ),
    )
  },
  async fragments(
    o: MethodOrigin,
    doc: string,
    source: string,
    page: number,
    query: string,
    signal?: AbortSignal,
  ) {
    const body = z
      .strictObject({
        page: z.number().int().min(1).max(1000),
        query: z.string().max(160),
      })
      .parse({ page, query })
    const data = await apiClient.post<z.infer<typeof fragments>>(
      endpoint(o) + '/sources/' + id.parse(doc),
      body,
      config(fragments, signal),
    )
    verify(data.items.every((c) => c.source.document === doc))
    if (data.source !== source)
      throw new APIError(409, 'SKILL_CHANGED', 'Source changed')
    return data
  },
  async save(o: MethodOrigin, change: MethodChange) {
    const input = mutation.parse(change)
    const { action, ...body } = input
    const d = checked(
      o,
      await apiClient.post<CompiledDesk>(
        endpoint(o) + '/' + action,
        body,
        config(compiledDesk),
      ),
    )
    verify(d.head !== input.head || action === 'rehearse')
    if (input.action === 'publish')
      verify(
        d.active?.proof === input.trial &&
          d.active.status === 'current' &&
          !d.trial,
      )
    if (input.action === 'withdraw') verify(d.active === null)
    if (input.action === 'rehearse')
      verify(
        d.trial?.status === 'current' &&
          isEqual(d.trial.draft, input.draft) &&
          d.source.source === input.source,
      )
    return d
  },
}
