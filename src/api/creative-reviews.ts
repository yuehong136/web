import { z } from 'zod'
import { apiClient, APIError } from '@/api/client'
import {
  newId,
  studioValue,
  studioWrite,
  studioPart,
  studioConfig,
  studioBlob,
  reviewHeaders,
} from '@/api/creative'
import { studioId as id } from '@/api/creative-document'
import {
  teamRoot,
  teamRole,
  deltaSchema,
  type Scope,
} from '@/api/creative-team'

const number = z.number().int().positive()
const color = z.enum(['amber', 'mint', 'rose'])
const mark = z
  .strictObject({
    tool: z.enum(['draw', 'box', 'pin', 'arrow']),
    color,
    points: z.array(z.number().int().min(0).max(10000)).min(2).max(512),
  })
  .refine(
    ({ tool, points: p }) =>
      p.length % 2 === 0 &&
      (tool === 'pin'
        ? p.length === 2
        : tool === 'draw'
          ? p.length >= 4
          : p.length === 4),
  )
const note = z
  .object({
    id,
    author: z.string(),
    guest: z.boolean(),
    shared: z.boolean(),
    body: z.string().max(2000),
    marks: z.array(mark).max(12),
    start: z.number().int().nonnegative(),
    end: number,
    thread_id: id.nullable(),
    blocking: z.boolean(),
    resolved: z.boolean(),
    created_at: z.string(),
  })
  .refine((n) => n.end > n.start)
const kind = z.enum(['board', 'review'])
const state = z.enum(['open', 'changes', 'approved', 'published'])
const screen = z.object({
  title: z.string(),
  serial: number,
  state,
  kind,
  width: number,
  height: number,
  frames: number.max(43200),
  updated_at: z.string(),
})
const summary = screen.extend({
  id,
  number,
  revision_id: id,
  created_at: z.string(),
})
const entries = z.object({
  items: z.array(summary.extend({ open: z.number().int().nonnegative() })),
})
const pass = z.object({
  id,
  title: z.string(),
  created_at: z.string(),
  expires_at: z.string(),
  feedback: z.boolean(),
  revoked: z.boolean(),
  active: z.boolean(),
})
const fingerprint = z.string().regex(/^[a-f0-9]{64}$/)
const manifest = z.object({
  version: z.literal('cairvo-release/1'),
  review_id: id,
  revision_id: id,
  title: z.string(),
  kind,
  approved: z.string(),
  prior_id: id.nullable(),
  unresolved: z.number().int().nonnegative(),
  number,
  width: number,
  height: number,
  frames: number,
  sha256: fingerprint,
  bytes: number,
  document: fingerprint,
})
const decision = z.enum(['request', 'approve', 'reopen', 'publish'])
const step = z.object({
  action: decision,
  reason: z.string(),
  at: z.string(),
  name: z.string(),
  manifest: manifest.optional(),
})
const publication = z.object({
  manifest,
  previous: summary.nullable(),
  delta: deltaSchema.nullable(),
  proof: fingerprint,
})
const changes = { notes: z.array(note).max(500).optional() }
const room = summary.extend({
  ...changes,
  media_id: id.optional(),
  links: z.array(pass).optional(),
  decisions: z.array(step),
  role: teamRole,
})
const guestRoom = screen.extend({
  ...changes,
  alias: z.string(),
  expires_at: z.string(),
  feedback: z.boolean(),
})
export type Screening = z.infer<typeof summary>
export type ScreenInfo = z.infer<typeof screen>
export type Gate = z.infer<typeof pass>
export type ReleasePlan = z.infer<typeof publication>
export type Release = z.infer<typeof manifest>
export type Decision = z.infer<typeof decision>
export type Mark = z.infer<typeof mark>
export type Feedback = z.infer<typeof note>
export type Room = z.infer<typeof room> & { notes: Feedback[] }
export type GuestRoom = z.infer<typeof guestRoom> & { notes: Feedback[] }
export type PostNote = Pick<
  Feedback,
  'body' | 'start' | 'end' | 'blocking' | 'marks' | 'thread_id'
> & { to_guest: boolean }
export type Guest = { link: string; secret: string }
export type OpenReview = Pick<Screening, 'revision_id' | 'title' | 'kind'> & {
  media_id: string
}
export type NewGate = {
  title: string
  hours: 1 | 24 | 72 | 168
  feedback: boolean
  secret: string
}
const list = (s: Scope) => teamRoot(s) + '/reviews'
const path = (s: Scope, rid: string) => list(s) + '/' + studioPart(rid)
const guestPath = (access: Guest) =>
  '/v1/creative/screenings/' + studioPart(access.link)
function invalid(): never {
  throw new APIError(502, 'INVALID_REVIEW', 'review_changed')
}
function hydrate<T extends ScreenInfo & { notes?: Feedback[] }>(
  next: T,
  prior?: T,
) {
  const notes =
    next.notes ?? (prior?.serial === next.serial ? prior.notes : null)
  if (!notes || notes.some((n) => n.end > next.frames)) invalid()
  return { ...next, notes }
}
function mediaTypes(k: Screening['kind']) {
  return [k === 'review' ? 'video/mp4' : 'image/png']
}
export const reviews = {
  async list(s: Scope, signal?: AbortSignal) {
    return studioValue(
      entries,
      await apiClient.get<unknown>(list(s), { ...studioConfig, signal }),
    ).items
  },
  async create(s: Scope, body: OpenReview, key = newId()) {
    const result = studioValue(
      summary,
      await apiClient.post<unknown>(list(s), body, studioWrite(key)),
    )
    if (result.revision_id !== body.revision_id || result.kind !== body.kind)
      invalid()
    return result
  },
  async room(
    s: Scope,
    rid: string,
    signal?: AbortSignal,
    prior?: Room,
  ): Promise<Room> {
    const known = prior?.id === rid ? prior.serial : undefined
    const result = studioValue(
      room,
      await apiClient.get<unknown>(path(s, rid), {
        ...studioConfig,
        signal,
        params: { known },
      }),
    )
    if (result.id !== rid) invalid()
    return hydrate(result, known ? prior : undefined)
  },
  media(s: Scope, r: Screening, signal?: AbortSignal) {
    return studioBlob(
      path(s, r.id) + '/content',
      mediaTypes(r.kind),
      512 * 1024 ** 2,
      signal,
    )
  },
  async add(s: Scope, rid: string, body: PostNote, key: string) {
    return studioValue(
      note,
      await apiClient.post<unknown>(
        path(s, rid) + '/notes',
        body,
        studioWrite(key),
      ),
    )
  },
  async resolve(
    s: Scope,
    rid: string,
    nid: string,
    resolved: boolean,
    serial: number,
  ) {
    return studioValue(
      note,
      await apiClient.post<unknown>(
        path(s, rid) + '/notes/' + studioPart(nid) + '/resolve',
        { resolved, serial },
        studioConfig,
      ),
    )
  },
  async delta(s: Scope, rid: string, previous: string, signal?: AbortSignal) {
    return studioValue(
      deltaSchema,
      await apiClient.get<unknown>(
        path(s, rid) + '/compare/' + studioPart(previous),
        { ...studioConfig, signal },
      ),
    )
  },
  async publication(s: Scope, rid: string, signal?: AbortSignal) {
    const plan = studioValue(
      publication,
      await apiClient.get<unknown>(path(s, rid) + '/publication', {
        ...studioConfig,
        signal,
      }),
    )
    if (plan.manifest.review_id !== rid) invalid()
    return plan
  },
  async decide(
    s: Scope,
    rid: string,
    body: { action: Decision; reason: string; serial: number; proof?: string },
    key: string,
  ) {
    const next = studioValue(
      summary,
      await apiClient.post<unknown>(
        path(s, rid) + '/decisions',
        body,
        studioWrite(key),
      ),
    )
    if (next.id !== rid) invalid()
    return next
  },
  async grant(s: Scope, rid: string, body: NewGate, key: string) {
    return studioValue(
      pass,
      await apiClient.post<unknown>(path(s, rid) + '/passes', body, {
        ...studioWrite(key),
        redirect: 'error',
      }),
    )
  },
  async revoke(s: Scope, rid: string, link: string) {
    return studioValue(
      pass,
      await apiClient.post<unknown>(
        path(s, rid) + '/passes/' + studioPart(link) + '/revoke',
        {},
        studioConfig,
      ),
    )
  },
}
export const guestReview = {
  async room(
    g: Guest,
    signal?: AbortSignal,
    prior?: GuestRoom,
  ): Promise<GuestRoom> {
    const result = studioValue(
      guestRoom,
      await apiClient.get<unknown>(guestPath(g), {
        ...studioConfig,
        ...reviewHeaders(g.secret),
        signal,
        params: { known: prior?.serial },
      }),
    )
    return hydrate(result, prior)
  },
  async add(g: Guest, body: PostNote, key: string) {
    const access = reviewHeaders(g.secret)
    return studioValue(
      note,
      await apiClient.post<unknown>(guestPath(g) + '/notes', body, {
        ...studioConfig,
        ...access,
        headers: { ...access.headers, ...studioWrite(key).headers },
      }),
    )
  },
  media(g: Guest, kind: Screening['kind'], signal?: AbortSignal) {
    const secret = studioValue(fingerprint, g.secret)
    return studioBlob(
      guestPath(g) + '/content',
      mediaTypes(kind),
      512 * 1024 ** 2,
      signal,
      secret,
    )
  },
}
