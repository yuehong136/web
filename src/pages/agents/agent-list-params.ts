import { resolveCanvasCategory } from '@/lib/agent-kind'
import {
  AgentCanvasType,
  COMPILATION_GROUP,
  type AgentListParams,
} from '@/types/agent'
import { AGENTS_PAGE_SIZE } from './agents-route-data'

export const AGENT_SORTS = {
  updated: { orderby: 'update_time', desc: true },
  oldest: { orderby: 'update_time', desc: false },
  created: { orderby: 'create_time', desc: true },
  name: { orderby: 'title', desc: false },
} as const

export const AGENT_TIMES = ['relative', 'compact', 'detailed'] as const
export const AGENT_PAGE_SIZES = [6, 12, 24, 48]

export type AgentSort = keyof typeof AGENT_SORTS
export type AgentTimeFormat = (typeof AGENT_TIMES)[number]

/** The part of the agents page kept in its address. */
export interface AgentListState {
  keywords: string
  /**
   * What an agent is: `agent`, `pipeline`, or the label somebody stored with
   * it. The service has no list of those labels, so an unknown one is kept.
   */
  type: string[]
  tags: string[]
  owners: string[]
  sort: AgentSort
  time: AgentTimeFormat
  page: number
  pageSize: number
}

/** Longer ones are refused by the service. */
const TYPE_MAX_LENGTH = 32

const KEYS = {
  keywords: 'q',
  type: 'type',
  tags: 'tag',
  owners: 'owner',
  sort: 'sort',
  time: 'time',
  pageSize: 'size',
  page: 'page',
}
/** The service's own names, for links written with those. */
const ALIASES = {
  keywords: ['keywords'],
  type: ['canvas_type', 'canvas_category'],
  tags: ['tags'],
  owners: ['owner_ids'],
  pageSize: ['page_size'],
}

export const isAgentKind = (
  type: string,
): type is AgentCanvasType | typeof COMPILATION_GROUP =>
  type === AgentCanvasType.AGENT ||
  type === AgentCanvasType.PIPELINE ||
  type === COMPILATION_GROUP

/** `agent_canvas` and `dataflow_canvas` are how the service says it. */
const typeOf = (value: string) =>
  Object.values(AgentCanvasType).find(
    (kind) => resolveCanvasCategory(kind) === value,
  ) ?? value

const listOf = (values: string[]) => [
  ...new Set(values.map((value) => value.trim()).filter(Boolean)),
]

const choice = <T extends string>(
  value: string | null,
  known: readonly T[],
  fallback: T,
) => known.find((item) => item === value) ?? fallback

/** Anything the page could not have written falls back to its default. */
export function readAgentListState(search: URLSearchParams): AgentListState {
  const aliased = (names: string[]) =>
    names.flatMap((name) => search.getAll(name))
  const commaSeparated = (names: string[]) =>
    aliased(names).flatMap((value) => value.split(','))
  const types = listOf([
    ...search.getAll(KEYS.type),
    ...aliased(ALIASES.type),
  ]).map(typeOf)
  const page = search.get(KEYS.page) ?? ''
  const pageSize = Number(
    search.get(KEYS.pageSize) ?? search.get(ALIASES.pageSize[0]),
  )
  return {
    keywords: (
      search.get(KEYS.keywords) ??
      search.get(ALIASES.keywords[0]) ??
      ''
    ).trim(),
    // One request carries one kind and one label.
    type: [
      types.find(isAgentKind),
      types.find(
        (type) => !isAgentKind(type) && type.length <= TYPE_MAX_LENGTH,
      ),
    ].filter((type) => type !== undefined),
    tags: listOf([
      ...search.getAll(KEYS.tags),
      ...commaSeparated(ALIASES.tags),
    ]),
    owners: listOf([
      ...search.getAll(KEYS.owners),
      ...commaSeparated(ALIASES.owners),
    ]),
    sort: choice(
      search.get(KEYS.sort),
      Object.keys(AGENT_SORTS) as AgentSort[],
      'updated',
    ),
    time: choice(search.get(KEYS.time), AGENT_TIMES, 'relative'),
    page: /^[1-9]\d{0,5}$/.test(page) ? Number(page) : 1,
    pageSize: AGENT_PAGE_SIZES.includes(pageSize) ? pageSize : AGENTS_PAGE_SIZE,
  }
}

/** Writes the list into `search`, leaving out defaults and keeping the rest. */
export function writeAgentListState(
  search: URLSearchParams,
  value: AgentListState,
): URLSearchParams {
  const next = new URLSearchParams(search)
  for (const key of [...Object.values(KEYS), ...Object.values(ALIASES).flat()])
    next.delete(key)
  if (value.keywords) next.set(KEYS.keywords, value.keywords)
  for (const type of value.type) next.append(KEYS.type, type)
  for (const tag of value.tags) next.append(KEYS.tags, tag)
  for (const owner of value.owners) next.append(KEYS.owners, owner)
  if (value.sort !== 'updated') next.set(KEYS.sort, value.sort)
  if (value.time !== 'relative') next.set(KEYS.time, value.time)
  if (value.pageSize !== AGENTS_PAGE_SIZE)
    next.set(KEYS.pageSize, String(value.pageSize))
  if (value.page > 1) next.set(KEYS.page, String(value.page))
  return next
}

/** The request for one page of the list. */
export function agentListRequest(value: AgentListState): AgentListParams {
  const kind = value.type.find(isAgentKind)
  return {
    // With owner_ids the service answers with every authorized agent at once.
    page: value.owners.length ? 1 : value.page,
    page_size: value.pageSize,
    ...AGENT_SORTS[value.sort],
    keywords: value.keywords,
    canvas_category:
      kind === COMPILATION_GROUP ? kind : kind && resolveCanvasCategory(kind),
    canvas_type: value.type.find((type) => !isAgentKind(type)),
    owner_ids: value.owners.length ? value.owners : undefined,
    tags: value.tags,
  }
}
