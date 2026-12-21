import { z } from 'zod'
import { apiClient, APIError } from '@/api/client'
import {
  studioValue,
  studioWrite,
  studioPart,
  studioConfig,
  teamPath,
  editHeaders,
  newId,
  studioBlob,
} from '@/api/creative'
import {
  projectSchema,
  branchSchema,
  snapshotSchema,
  capabilitySchema,
  assetSchema,
  historySchema,
  cutSchema,
  studioId as id,
} from '@/api/creative-document'

const role = z.enum(['editor', 'reviewer', 'approver'])
export const teamRole = z.enum(['owner', ...role.options])
const person = z.object({ id, name: z.string() })
const inbox = z.object({
  items: z.array(
    z.object({
      project: projectSchema,
      branch: branchSchema,
      role,
      author: z.string(),
      screening: z
        .object({
          id,
          kind: z.enum(['review', 'board']),
          number: z.number().int().positive(),
          frames: z.number().int().positive().max(43200),
          state: z.enum(['open', 'changes', 'approved', 'published']),
          title: z.string(),
          open: z.number().int().nonnegative(),
          poster: z.boolean(),
        })
        .nullable(),
    }),
  ),
})
const directory = z.object({ items: z.array(person), more: z.boolean() })
const teamInfo = z.object({
  role: teamRole,
  head: z.number().int().positive(),
  branch: z.string(),
  project: z.string(),
  server_time: z.string(),
  checkout: person
    .extend({ mine: z.boolean(), expires_at: z.string() })
    .nullable(),
  members: z.array(person.extend({ user_id: id, role, active: z.boolean() })),
})
const sharedSnapshot = snapshotSchema.extend({ capabilities: capabilitySchema })
const count = z.number().int().nonnegative()
export const deltaSchema = z.object({
  same_media: z.boolean().optional(),
  format: z.boolean(),
  audio: z.boolean(),
  board: z.boolean(),
  layers: count,
  items: z.array(
    z.object({
      id,
      title: z.string(),
      before: count.nullable(),
      after: count.nullable(),
      old_frames: count,
      frames: count,
      flags: z.array(
        z.enum([
          'start',
          'frames',
          'picture',
          'dialogue',
          'look',
          'lock',
          'title',
          'added',
          'removed',
        ]),
      ),
    }),
  ),
})
const mergeSchema = z.object({
  base: historySchema,
  current: historySchema,
  incoming: historySchema,
  document: cutSchema.nullable(),
  delta: deltaSchema,
  board: deltaSchema,
  conflicts: z.array(
    z.object({
      key: z.string(),
      base: z.unknown(),
      current: z.unknown(),
      incoming: z.unknown(),
    }),
  ),
})
export type SharedItem = z.infer<typeof inbox>['items'][number]
export type TeamInfo = z.infer<typeof teamInfo>
export type TeamRole = z.infer<typeof role>
export type Delta = z.infer<typeof deltaSchema>
export type MergePlan = z.infer<typeof mergeSchema>
export type ConflictChoices = Record<string, 'current' | 'incoming'>
export type Scope = { owner: string; pid: string; bid: string }
export const teamRoot = ({ pid, bid }: Scope) => teamPath(pid, bid)

export const teamKeys = {
  inbox: (who: string) => ['creative', who, 'inbox'] as const,
  info: (s: Scope) => ['creative', s.owner, 'team', s.pid, s.bid] as const,
  memberCut: (s: Scope) => [...teamKeys.info(s), 'cut'] as const,
  reviews: (s: Scope) => [...teamKeys.info(s), 'reviews'] as const,
  detail: (s: Scope, rid: string) => [...teamKeys.reviews(s), rid] as const,
  delivery: (s: Scope, rid: string) =>
    [...teamKeys.detail(s, rid), 'media'] as const,
  compare: (s: Scope, rid: string, old: string) =>
    [...teamKeys.detail(s, rid), 'diff', old] as const,
  visitor: (link: string, session: string) =>
    ['studio-screen', link, session] as const,
}
export const newSecret = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(32)), (n) =>
    n.toString(16).padStart(2, '0'),
  ).join('')
export type Checkout =
  | { action: 'acquire'; proof: string }
  | { action: 'break'; checkout_id: string }
  | { action: 'release' | 'renew'; proof: string; checkout_id: string }
export const teams = {
  async inbox(signal?: AbortSignal) {
    return studioValue(
      inbox,
      await apiClient.get<unknown>('/v1/creative/team/inbox', {
        ...studioConfig,
        signal,
      }),
    ).items
  },
  poster(s: Scope, id: string, signal?: AbortSignal) {
    return studioBlob(
      teamRoot(s) + '/reviews/' + studioPart(id) + '/poster',
      ['image/webp'],
      512 * 1024,
      signal,
    )
  },
  async info(s: Scope, signal?: AbortSignal) {
    return studioValue(
      teamInfo,
      await apiClient.get<unknown>(teamRoot(s), { ...studioConfig, signal }),
    )
  },
  async directory(s: Scope, search: string, signal?: AbortSignal) {
    return studioValue(
      directory,
      await apiClient.post<unknown>(
        teamRoot(s) + '/directory',
        { search },
        { ...studioConfig, signal },
      ),
    )
  },
  async grant(s: Scope, user_id: string, role: TeamRole, key = newId()) {
    return studioValue(
      teamInfo,
      await apiClient.post<unknown>(
        teamRoot(s) + '/members',
        { user_id: studioPart(user_id), role },
        studioWrite(key),
      ),
    )
  },
  async revoke(s: Scope, id: string) {
    return studioValue(
      teamInfo,
      await apiClient.post<unknown>(
        teamRoot(s) + '/members/' + studioPart(id) + '/revoke',
        {},
        studioConfig,
      ),
    )
  },
  async lock(
    s: Scope,
    action: Checkout,
    revision?: string,
    signal?: AbortSignal,
  ) {
    return studioValue(
      teamInfo,
      await apiClient.post<unknown>(teamRoot(s) + '/checkout', action, {
        ...(revision ? editHeaders(revision) : studioConfig),
        redirect: 'error',
        signal,
      }),
    )
  },
  async open(s: Scope, signal?: AbortSignal) {
    const cut = studioValue(
      sharedSnapshot,
      await apiClient.get<unknown>(teamRoot(s) + '/cut', {
        ...studioConfig,
        signal,
      }),
    )
    if (
      !cut.capabilities.enabled ||
      !cut.capabilities.collaboration ||
      cut.capabilities.shoots ||
      cut.capabilities.planner ||
      cut.capabilities.production ||
      cut.project.id !== s.pid ||
      cut.revision.branch_id !== s.bid ||
      cut.branches.length !== 1 ||
      cut.branches[0].id !== s.bid ||
      cut.branches[0].head !== cut.revision.number ||
      cut.assets.some((a) => a.variants.includes('original'))
    )
      throw new APIError(502, 'INCONSISTENT_SHARED_CUT', 'invalid_document')
    return { ...cut, capabilities: cut.capabilities }
  },
  async upload(s: Scope, file: File, proof: string, key = newId()) {
    if (file.size > 128 * 1024 ** 2)
      throw new APIError(413, 'FILE_SIZE', 'media_too_large')
    const config = studioWrite(key, 240000)
    return studioValue(
      assetSchema,
      await apiClient.upload<unknown>(
        teamRoot(s) + '/uploads',
        file,
        undefined,
        {
          ...config,
          redirect: 'error',
          headers: { ...config.headers, 'X-Studio-Checkout': proof },
        },
      ),
    )
  },
  async merge(
    s: Scope,
    current: string,
    incoming: string,
    choices: ConflictChoices,
    signal?: AbortSignal,
  ) {
    const plan = studioValue(
      mergeSchema,
      await apiClient.post<unknown>(
        teamRoot(s) + '/merge',
        { source_id: studioPart(incoming), choices },
        { ...editHeaders(current), signal },
      ),
    )
    if (
      plan.current.id !== current ||
      plan.current.branch_id !== s.bid ||
      plan.incoming.id !== incoming
    )
      throw new APIError(409, 'MERGE_STALE', 'merge_changed')
    return plan
  },
}
