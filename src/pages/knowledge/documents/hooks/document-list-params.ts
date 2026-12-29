import {
  DEFAULT_PAGE_SIZE,
  EMPTY_METADATA_FIELD,
  PAGE_SIZE_OPTIONS,
} from '../constants'
import type { SortConfig } from '../types'

export const DOCUMENT_SORTS = {
  newest: { orderby: 'create_time', desc: true },
  oldest: { orderby: 'create_time', desc: false },
  name: { orderby: 'name', desc: false },
  updated: { orderby: 'update_time', desc: true },
} as const satisfies Record<string, SortConfig>

export type DocumentSort = keyof typeof DOCUMENT_SORTS

/** The part of the documents page kept in its address. */
export interface DocumentListParams {
  keywords: string
  page: number
  pageSize: number
  sort: DocumentSort
  type: string[]
  run: string[]
}

const DEFAULT_SORT: DocumentSort = 'newest'
const KEYS = {
  keywords: 'q',
  page: 'page',
  pageSize: 'size',
  sort: 'sort',
  type: 'type',
  run: 'status',
}

const isSort = (value: string | null): value is DocumentSort =>
  value !== null && Object.hasOwn(DOCUMENT_SORTS, value)

const isStatus = (value: string) =>
  /^\d$/.test(value) || value === EMPTY_METADATA_FIELD

const unique = (values: string[]) => [...new Set(values.filter(Boolean))]

/** Anything the page could not have written falls back to its default. */
export function readDocumentListParams(
  search: URLSearchParams,
): DocumentListParams {
  const page = search.get(KEYS.page) ?? ''
  const pageSize = Number(search.get(KEYS.pageSize))
  const sort = search.get(KEYS.sort)
  return {
    keywords: (search.get(KEYS.keywords) ?? '').trim(),
    page: /^[1-9]\d{0,5}$/.test(page) ? Number(page) : 1,
    pageSize: PAGE_SIZE_OPTIONS.includes(pageSize)
      ? pageSize
      : DEFAULT_PAGE_SIZE,
    sort: isSort(sort) ? sort : DEFAULT_SORT,
    type: unique(search.getAll(KEYS.type)),
    run: unique(search.getAll(KEYS.run)).filter(isStatus),
  }
}

/** Writes the list into `search`, leaving out defaults and keeping the rest. */
export function writeDocumentListParams(
  search: URLSearchParams,
  value: DocumentListParams,
): URLSearchParams {
  const next = new URLSearchParams(search)
  for (const key of Object.values(KEYS)) next.delete(key)
  if (value.keywords) next.set(KEYS.keywords, value.keywords)
  for (const type of value.type) next.append(KEYS.type, type)
  for (const status of value.run) next.append(KEYS.run, status)
  if (value.sort !== DEFAULT_SORT) next.set(KEYS.sort, value.sort)
  if (value.pageSize !== DEFAULT_PAGE_SIZE)
    next.set(KEYS.pageSize, String(value.pageSize))
  if (value.page > 1) next.set(KEYS.page, String(value.page))
  return next
}

type MetadataFilter = Record<string, string[]>

/**
 * Metadata filters are free-form names and values, so they travel with the
 * history entry instead of the address: back and reload keep them, a copied
 * link does not carry them.
 */
export function readMetadataFilter(state: unknown): MetadataFilter {
  const stored =
    typeof state === 'object' && state !== null && 'documentMetadata' in state
      ? state.documentMetadata
      : undefined
  if (typeof stored !== 'object' || stored === null) return {}
  return Object.fromEntries(
    Object.entries(stored).filter(
      ([, values]) =>
        Array.isArray(values) &&
        values.length > 0 &&
        values.every((value) => typeof value === 'string'),
    ),
  ) as MetadataFilter
}

export function writeMetadataFilter(
  state: unknown,
  metadata: MetadataFilter,
): Record<string, unknown> | null {
  const next: Record<string, unknown> =
    typeof state === 'object' && state !== null ? { ...state } : {}
  delete next.documentMetadata
  if (Object.values(metadata).some((values) => values.length))
    next.documentMetadata = metadata
  return Object.keys(next).length ? next : null
}
