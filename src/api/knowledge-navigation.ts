import { apiClient, APIError } from './client'
import { knowledgeRestConfig } from './knowledge-config'

export type NavigationItem = {
  id?: string
  name: string
  description: string
  doc_count: number
  parent_kwd?: string
  has_children: boolean
} & (
  | { type: 'cluster' }
  | {
      type: 'doc'
      doc_id: string
      matched?: boolean
      match_kind?: 'doc' | 'chapter' | 'both'
      matched_chapters?: string[]
    }
)

export interface NavigationResult {
  items: NavigationItem[]
  total: number
  doc_count?: number
  revision?: string
  can_delete?: boolean
}

function isSegment(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    !!value.trim() &&
    value !== '.' &&
    value !== '..' &&
    !/[\\/]/.test(value)
  )
}
function validCount(count: unknown) {
  return typeof count === 'number' && Number.isSafeInteger(count) && count >= 0
}
function invalid(): never {
  throw new APIError(502, 'INVALID_NAVIGATION', 'Invalid outline response')
}

function verifyNodes(
  result: NavigationResult,
  name: string | undefined,
  search: boolean,
) {
  if (
    !result ||
    !validCount(result.total) ||
    !Array.isArray(result.items) ||
    (result.doc_count !== undefined && !validCount(result.doc_count)) ||
    (result.can_delete !== undefined &&
      typeof result.can_delete !== 'boolean') ||
    (result.revision !== undefined && !/^[0-9a-f]{64}$/.test(result.revision))
  )
    invalid()
  const parents = new Map<string, string>()
  const docIds = new Set<string>()
  const ids = new Set<string>()
  const matches = new Set<string>()
  for (const row of result.items) {
    if (
      !row ||
      typeof row.name !== 'string' ||
      !row.name.trim() ||
      typeof row.description !== 'string' ||
      !validCount(row.doc_count) ||
      typeof row.has_children !== 'boolean' ||
      (row.parent_kwd !== undefined && !isSegment(row.parent_kwd))
    )
      invalid()
    if (row.id !== undefined) {
      if (!isSegment(row.id) || ids.has(row.id)) invalid()
      ids.add(row.id)
    }
    const parent = row.parent_kwd ?? name ?? 'root'
    if ((name !== undefined || !search) && parent !== (name ?? 'root'))
      invalid()
    if (row.type === 'cluster') {
      if (
        !isSegment(row.name) ||
        row.name === 'root' ||
        row.name === parent ||
        parents.has(row.name)
      )
        invalid()
      parents.set(row.name, parent)
    } else if (row.type === 'doc') {
      if (!isSegment(row.doc_id) || row.has_children || docIds.has(row.doc_id))
        invalid()
      docIds.add(row.doc_id)
      if (row.matched !== undefined && typeof row.matched !== 'boolean')
        invalid()
      if (search && !name) {
        if (
          !row.matched ||
          !row.match_kind ||
          !['doc', 'chapter', 'both'].includes(row.match_kind)
        )
          invalid()
        if (parent !== 'root') matches.add(parent)
      }
      if (row.match_kind === 'chapter' || row.match_kind === 'both') {
        if (
          !Array.isArray(row.matched_chapters) ||
          !row.matched_chapters.length ||
          row.matched_chapters.some(
            (chapter) => typeof chapter !== 'string' || !chapter.trim(),
          )
        )
          invalid()
      } else if (row.matched_chapters !== undefined) invalid()
    } else invalid()
  }
  if (
    result.total !==
    (name !== undefined
      ? result.items.length
      : search
        ? matches.size
        : parents.size)
  )
    invalid()
  if (name !== undefined || !search) return
  // Follow every matching leaf once. A disconnected branch cannot be rendered
  // as a root, even if the server reports the correct number of matches.
  const connected = new Set<string>()
  for (const start of matches) {
    const path = new Set<string>()
    let next = start
    while (next !== 'root' && !connected.has(next)) {
      if (path.has(next)) invalid()
      path.add(next)
      next = parents.get(next) ?? invalid()
    }
    for (const parent of path) connected.add(parent)
  }
  if (connected.size !== parents.size) invalid()
}

export async function readNavigation(
  id: string,
  keywords: string,
  name?: string,
  signal?: AbortSignal,
): Promise<NavigationResult> {
  if (!isSegment(id) || (name !== undefined && !isSegment(name)))
    throw new APIError(400, 'INVALID_PATH', 'Invalid outline path')
  const root = '/v1/datasets/' + encodeURIComponent(id) + '/navigation'
  const path =
    name === undefined
      ? root
      : root + '/' + encodeURIComponent(name) + '/children'
  const term = keywords.trim()
  const owner = apiClient.captureOwner()
  const result = await apiClient.get<NavigationResult>(path, {
    ...knowledgeRestConfig,
    responseContract: 'rest200',
    signal,
    params: term ? { keywords: term } : undefined,
  })
  if (signal?.aborted || !owner())
    throw new DOMException('Aborted', 'AbortError')
  verifyNodes(result, name, !!term)
  return result
}
