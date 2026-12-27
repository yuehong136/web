import type { CompilationGraph } from '@/api/knowledge-compilation'

type Entity = CompilationGraph['entities'][number]

// Structure graphs may have no stable IDs. In that case the extractor groups
// by name and type. A label alone cannot identify two different kinds of node.
export function mindMapEntities(entities: Entity[]) {
  const unique = new Map<string, Entity>()
  for (const entity of entities) {
    const id = entity.id || entity.slug
    const key = JSON.stringify(
      id
        ? [id]
        : [
            entity.name,
            entity.type ?? 'other',
            entity.name ? null : unique.size,
          ],
    )
    const previous = unique.get(key)
    unique.set(key, {
      ...(previous ?? entity),
      description:
        previous?.description || entity.description || entity.discription,
      source_chunk_ids: [
        ...new Set(
          [
            ...(previous?.source_chunk_ids ?? []),
            ...(entity.source_chunk_ids ?? []),
          ].filter((source) => source.trim()),
        ),
      ],
    })
  }
  return [...unique.values()]
}

// A child may join one tree only. Track each tree's representative separately
// from the real parent so long chains need no recursive ancestry walk.
export function branchFilter() {
  const roots = new Map<string, string>()
  const rootOf = (key: string) => {
    while (roots.has(key)) {
      const parent = roots.get(key)!
      if (roots.has(parent)) roots.set(key, roots.get(parent)!)
      key = parent
    }
    return key
  }
  return (parent: string, child: string, type?: string) => {
    if (type !== 'has_branch' && type !== 'has_sub_branch') return false
    if (roots.has(child)) return false
    const root = rootOf(parent)
    if (root === child) return false
    roots.set(child, root)
    return true
  }
}

interface Row {
  key: string
  depth: number
  start: number
  end: number
  expanded?: boolean
}

// Each visible leaf occupies one row and each branch spans all of its leaves.
// The grid can size rows to the translated text, without measuring each label.
export function mindMapRows(
  order: { key: string; depth: number }[],
  children: Map<string, string[]>,
  collapsed: Set<string>,
) {
  const rows: Row[] = []
  const open: Row[] = []
  let next = 1
  for (const { key, depth } of order) {
    if (depth > open.length) continue
    while (open.length > depth) open.pop()!.end = next
    const expanded = children.has(key) ? !collapsed.has(key) : undefined
    const row = { key, depth, start: next, end: next + 1, expanded }
    rows.push(row)
    if (expanded) open.push(row)
    else next++
  }
  for (const row of open) row.end = next
  return rows
}
