import { z } from 'zod'
import isEqual from 'lodash/isEqual'
import { inspection, retainedStamp } from '@/api/creative-evidence'
import { apiClient } from '@/api/client'
import {
  cameraRecipe,
  skillRef,
  skillStamp,
  invocation,
  type SkillInvocation,
} from '@/api/creative-recipes'
import { assetSchema, studioId as id } from '@/api/creative-document'
import {
  editHeaders,
  projectPath,
  studioBlob,
  studioConfig,
  studioPart,
  studioValue,
} from '@/api/creative'
import type { EditMark } from '@/api/image-edits'

const unsigned = z.number().int().nonnegative()
const coord = unsigned.max(1000)
const route = z.enum([
  'mask',
  'whole',
  'markup',
  'pair',
  'first',
  'references',
  'ideas',
])
export const shootAdapter = z.object({
  id,
  name: z.string(),
  provider: z.string(),
  instance: z.string(),
  routes: z.array(route),
})
const catalog = z.object({
  items: z.array(shootAdapter),
  max_variants: z.literal(4),
  max_frames: z.literal(288),
})
const action = z.enum(['edit', 'motion', 'frame', 'camera', 'layout', 'ideas'])
const key = z.object({
  at: unsigned,
  x: coord,
  y: coord,
  zoom: unsigned.min(100).max(250),
})
const variant = z.object({
  picture_id: id.nullable(),
  caption: z.string().max(280).nullable(),
})
const mark = z.object({
  kind: z.enum(['brush', 'erase', 'pin', 'arrow', 'box']),
  points: z
    .array(z.object({ x: unsigned.max(10000), y: unsigned.max(10000) }))
    .min(1)
    .max(256),
  width: unsigned.min(30).max(4000),
})
// The receipt retains geometry and editable captions. The sending copy alone
// carries private per-mark instructions and variant prompts.
const placement = z.object({
  revision_id: id,
  target_id: id,
  action,
  model_id: id.nullable(),
  start: unsigned,
  end: unsigned,
  frame: unsigned,
  text_id: id.nullable(),
  mode: z.enum(['mask', 'whole', 'markup']),
  feather: unsigned.max(64),
  marks: z.array(mark).max(12),
  variants: z.array(variant).min(1).max(4),
  reference_ids: z.array(id).max(3),
  first_id: id.nullable(),
  last_id: id.nullable(),
  use_last: z.boolean(),
  resolution: z.enum(['480p', '720p']),
  keys: z.array(key).max(8),
  crop: coord.optional(),
  language: z.enum(['en', 'zh']),
  skill: skillRef.optional(),
})
const currency = z.enum(['USD', 'CNY']).nullable()
export const trialCost = z.object({
  calls: unsigned.max(4),
  currency,
  amount_micros: unsigned.nullable(),
  source: z.string().nullable(),
  basis: z.enum(['local', 'estimate', 'metered', 'unknown']),
  rate: unsigned.optional(),
})
const scope = z.object({
  adapter: z.literal('studio-shoot/1'),
  action,
  route: z.union([route, z.enum(['layout', 'frame', 'camera'])]),
  track: z.enum(['v1', 'board']),
  source_id: id.nullable(),
  start: unsigned,
  branch_id: id,
  number: unsigned,
  direction: placement,
  skill: skillStamp.optional(),
  provider: z.string().nullable(),
  instance: z.string().nullable(),
  model: z.string().nullable(),
  size: z.tuple([unsigned.positive(), unsigned.positive()]),
  seconds: unsigned,
  cost: trialCost,
  selected_pixels: unsigned.nullable(),
  previous_unknown: z.boolean(),
})
const result = z.object({
  inspection: inspection.optional(),
  state: z.enum([
    'waiting',
    'sending',
    'submitted',
    'copying',
    'running',
    'failed',
    'uncertain',
    'complete',
    'recoverable',
    'stopped',
  ]),
  asset_id: id.optional(),
  raw_id: id.optional(),
  error: z.string().nullish(),
  ideas: z
    .array(
      z.object({ label: z.string().max(60), instruction: z.string().max(600) }),
    )
    .max(3)
    .optional(),
  source: z.string().nullish(),
  currency: currency.optional(),
  cost_micros: unsigned.nullish(),
  tokens: unsigned.nullish(),
  submitted: z.boolean().optional(),
  progress: z.string().optional(),
  move: z
    .object({ label: z.string().min(1).max(60), recipe: cameraRecipe })
    .optional(),
})
export const shootReceipt = z
  .object({
    id,
    state: z.enum([
      'quoted',
      'expired',
      'queued',
      'running',
      'complete',
      'partial',
      'failed',
      'uncertain',
      'recoverable',
      'stopped',
    ]),
    created_at: z.string().datetime({ offset: true }),
    expires_at: z.string().datetime({ offset: true }),
    scope,
    proof: z.string().regex(/^[0-9a-f]{64}$/),
    stopping: z.boolean(),
    items: z.array(result).min(1).max(4),
  })
  .refine(
    ({ id, scope: s, items }) =>
      items.every(
        ({ inspection: r, asset_id, state }, i) =>
          !r ||
          (state === 'complete' &&
            r.shoot_id === id &&
            r.target_id === s.direction.target_id &&
            r.variant === i &&
            r.asset_id === asset_id),
      ) &&
      s.direction.action === s.action &&
      s.direction.variants.length === items.length &&
      s.direction.start <= s.direction.frame &&
      s.direction.frame < s.direction.end &&
      s.direction.end - s.direction.start <= 288 &&
      s.cost.calls === (s.direction.model_id ? items.length : 0) &&
      (s.cost.basis === 'local') === !s.direction.model_id,
  )
const recent = z.object({
  items: z.array(shootReceipt),
  assets: z.array(assetSchema),
})
export type Shoot = z.infer<typeof shootReceipt>
export type ShootItem = z.infer<typeof result>
export type ShootAction = z.infer<typeof action>
export type ShootModel = z.infer<typeof shootAdapter>
export type ShootRoute = z.infer<typeof route>
export type Direction = Omit<
  z.infer<typeof placement>,
  'marks' | 'variants' | 'skill'
> & {
  skill?: SkillInvocation
  marks: EditMark[]
  variants: (z.infer<typeof variant> & { prompt: string })[]
}
const generated = placement.extend({
  skill: invocation,
  marks: z.array(mark.extend({ note: z.string().max(1200) })).length(0),
  variants: z
    .array(variant.extend({ prompt: z.string().max(1800) }))
    .min(1)
    .max(4),
})
const skillEntry = z
  .object({ offer: shootReceipt, direction: generated })
  .refine(({ offer, direction: d }) => {
    const s = offer.scope
    return (
      s.skill?.id === d.skill.source &&
      s.direction.skill?.source === d.skill.source &&
      s.action === d.action &&
      s.direction.target_id === d.target_id &&
      s.direction.revision_id === d.revision_id &&
      s.direction.model_id === d.model_id &&
      s.direction.start === d.start &&
      s.direction.end === d.end &&
      s.direction.frame === d.frame &&
      s.direction.crop === d.crop &&
      (d.crop === undefined || d.action === 'camera') &&
      isEqual(d.keys, s.direction.keys) &&
      isEqual(d.skill.controls, s.direction.skill?.controls) &&
      d.variants.length === s.direction.variants.length &&
      d.reference_ids.length === 0 &&
      !d.first_id &&
      !d.last_id &&
      !d.use_last &&
      !d.variants.some((v) => v.picture_id) &&
      d.mode === 'whole'
    )
  })
export const skillQuote = skillEntry.refine(
  ({ offer }) => offer.state === 'quoted',
)
export function keptTake(r: z.infer<typeof retainedStamp>, offer: Shoot) {
  const x = offer.items[0]?.inspection
  return (
    offer.state === 'complete' &&
    offer.scope.action === 'camera' &&
    !offer.scope.cost.calls &&
    !offer.scope.previous_unknown &&
    offer.items.length === 1 &&
    x?.status === 'checked' &&
    x.frames === x.expected &&
    x.shoot_id === r.shoot_id &&
    x.target_id === r.target_id &&
    x.asset_id === r.asset_id &&
    x.digest === r.digest &&
    x.proxy_digest === r.proxy_digest &&
    x.variant === 0
  )
}
export const batchEntry = skillEntry
  .safeExtend({ reused: retainedStamp.optional() })
  .refine(({ direction }) => direction.crop === undefined)
  .refine(({ offer, reused, direction }) =>
    reused
      ? keptTake(reused, offer) &&
        isEqual(direction.keys, offer.scope.direction.keys) &&
        isEqual(direction.skill.controls, offer.scope.direction.skill?.controls)
      : offer.state === 'quoted',
  )
export type Consent = {
  accept_metered: boolean
  accept_unknown: boolean
  acknowledge_previous: boolean
}
const path = (pid: string) => projectPath(pid) + '/shoots'
export const shooting = (r: Shoot) =>
  r.state === 'queued' || r.state === 'running'
export const shoots = {
  async catalog(signal?: AbortSignal) {
    return studioValue(
      catalog,
      await apiClient.get<unknown>('/v1/creative/shoots', {
        ...studioConfig,
        signal,
      }),
    ).items
  },
  frame(
    pid: string,
    rid: string,
    tid: string,
    frame: number,
    signal?: AbortSignal,
  ) {
    return studioBlob(
      projectPath(pid) +
        '/revisions/' +
        studioPart(rid) +
        '/frames/' +
        studioPart(tid) +
        '?frame=' +
        unsigned.parse(frame),
      ['image/png'],
      128 * 1024 ** 2,
      signal,
    )
  },
  async recent(pid: string, bid: string, signal?: AbortSignal) {
    return studioValue(
      recent,
      await apiClient.get<unknown>(
        path(pid) + '?branch_id=' + studioPart(bid),
        { ...studioConfig, signal },
      ),
    )
  },
  async quote(pid: string, direction: Direction, key: string) {
    return studioValue(
      shootReceipt,
      await apiClient.post<unknown>(path(pid), direction, {
        ...editHeaders(direction.revision_id, key),
        timeout: 120000,
      }),
    )
  },
  async approve(
    pid: string,
    offer: Shoot,
    direction: Direction,
    consent: Consent,
    key: string,
  ) {
    const { calls, currency, amount_micros } = offer.scope.cost
    return studioValue(
      shootReceipt,
      await apiClient.post<unknown>(
        path(pid) + '/' + studioPart(offer.id) + '/approve',
        {
          direction,
          proof: offer.proof,
          max_calls: calls,
          budget_micros: amount_micros,
          currency,
          ...consent,
        },
        editHeaders(direction.revision_id, key),
      ),
    )
  },
  async change(pid: string, sid: string, action: 'stop' | 'collect') {
    return studioValue(
      shootReceipt,
      await apiClient.post<unknown>(
        path(pid) + '/' + studioPart(sid) + '/' + action,
        {},
        studioConfig,
      ),
    )
  },
}
