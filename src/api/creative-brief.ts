import { z } from 'zod'
import { apiClient, APIError } from '@/api/client'
import {
  studioConfig,
  studioPart,
  studioValue,
  studioWrite,
} from '@/api/creative'
import { studioId as id } from '@/api/creative-document'
import { teamRoot, type Scope } from '@/api/creative-team'

const language = z.enum(['zh', 'en'])
const state = z.enum([
  'queued',
  'running',
  'failed',
  'complete',
  'interrupted',
  'cancelled',
])
const ids = z
  .array(id)
  .min(1)
  .max(8)
  .refine((notes) => new Set(notes).size === notes.length)
const selection = z.object({
  serial: z.number().int().positive(),
  language,
  notes: ids,
  model_id: id,
})
const quote = selection.extend({
  review_id: id,
  revision_id: id,
  model: z.string(),
  previous: id.nullable(),
  previous_state: state.nullable(),
  estimate_micros: z.number().int().nonnegative().nullable(),
  dispatches: z.literal(0),
  max_output: z.number().int().positive(),
  proof: z.string().regex(/^[a-f0-9]{64}$/),
})
const department = z.enum(['picture', 'edit', 'sound', 'direction', 'text'])
const task = z.strictObject({
  department,
  action: z.string().min(1).max(2000),
  check: z.string().max(500),
  note_id: id,
})
export const departments = department.options
const receipt = z
  .object({
    id,
    review_id: id,
    revision_id: id,
    parent_id: id.nullable(),
    notes: ids,
    language,
    serial: z.number().int().positive(),
    state,
    model: z.string().nullable(),
    created_at: z.string(),
    error: z.string().nullable(),
    tokens: z.number().int().nonnegative().nullable(),
    cost_usd: z.number().nonnegative().nullable(),
    price_source: z.string().nullable(),
    tasks: z.array(task).max(8),
  })
  .refine((r) =>
    r.state === 'complete'
      ? matches(
          r.tasks.map((t) => t.note_id),
          r.notes,
        )
      : r.tasks.length === 0,
  )
export type BriefSelection = z.infer<typeof selection>
export type BriefQuote = z.infer<typeof quote>
export type BriefReceipt = z.infer<typeof receipt>
export type HandoffTask = z.infer<typeof task>
export type BriefSource = { id: string; revision_id: string }
type Save = {
  tasks: HandoffTask[]
  parent_id: string | null
  language: BriefSelection['language']
}
const path = (s: Scope, r: BriefSource) =>
  teamRoot(s) + '/reviews/' + studioPart(r.id) + '/briefs'
function matches(a: string[], b: string[]) {
  return a.length === b.length && a.every((n, i) => n === b[i])
}
function ensure(check: boolean) {
  if (!check) throw new APIError(409, 'INVALID_BRIEF', 'brief_changed')
}
function bound(room: BriefSource, item: BriefReceipt | BriefQuote) {
  ensure(item.review_id === room.id && item.revision_id === room.revision_id)
}
export const briefs = {
  async list(s: Scope, r: BriefSource, signal?: AbortSignal) {
    const data = studioValue(
      z.object({ items: z.array(receipt).max(20) }),
      await apiClient.get<unknown>(path(s, r), { ...studioConfig, signal }),
    )
    data.items.forEach((i) => bound(r, i))
    return data.items
  },
  async quote(
    s: Scope,
    r: BriefSource,
    request: BriefSelection,
    signal?: AbortSignal,
  ) {
    const p = studioValue(
      quote,
      await apiClient.post<unknown>(path(s, r) + '/quote', request, {
        ...studioConfig,
        signal,
      }),
    )
    bound(r, p)
    ensure(
      p.language === request.language &&
        p.model_id === request.model_id &&
        p.serial === request.serial &&
        matches(p.notes, request.notes) &&
        !!p.previous === !!p.previous_state,
    )
    return p
  },
  async start(s: Scope, r: BriefSource, p: BriefQuote, key: string) {
    bound(r, p)
    const { proof, previous, language, serial, model_id, notes } = p
    const item = studioValue(
      receipt,
      await apiClient.post<unknown>(
        path(s, r),
        {
          selection: { language, serial, model_id, notes },
          proof,
          previous,
          confirm_one_call: true,
        },
        studioWrite(key),
      ),
    )
    bound(r, item)
    ensure(
      item.model === p.model &&
        item.language === language &&
        item.serial === serial &&
        matches(item.notes, notes),
    )
    return item
  },
  async save(s: Scope, r: BriefSource, input: Save, key: string) {
    const item = studioValue(
      receipt,
      await apiClient.post<unknown>(
        path(s, r) + '/save',
        input,
        studioWrite(key),
      ),
    )
    bound(r, item)
    ensure(
      item.parent_id === input.parent_id &&
        item.state === 'complete' &&
        item.model === null &&
        matches(
          item.notes,
          input.tasks.map((t) => t.note_id),
        ),
    )
    return item
  },
}
