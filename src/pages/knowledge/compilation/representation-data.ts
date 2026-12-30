import type { CompilationGraph } from '@/api/knowledge-compilation'
import type { KnowledgeGraph } from '@/types/api'
import { entityName } from './common'
import { branchFilter, mindMapEntities } from './mind-map-data'

type Entity = CompilationGraph['entities'][number]

// Keep dataset slugs and source IDs intact. Repeated headings are separate
// entries. An ambiguous name-only edge cannot identify a specific heading.
export function indexGraph(
  graph: CompilationGraph,
  kind: string | undefined,
  unnamed: string,
) {
  const names = new Map<string, string | null>()
  const keys = new Map<string, string | null>()
  const entries = new Map<string, Entity>()
  const add = (map: Map<string, string | null>, value: string, key: string) =>
    map.set(value, map.has(value) ? null : key)
  const data: KnowledgeGraph = { nodes: [], edges: [] }
  const mindMap = kind === 'mind_map' || kind === 'session_essence'
  const attach = mindMap ? branchFilter() : undefined
  const entities = mindMap ? mindMapEntities(graph.entities) : graph.entities
  entities.forEach((entity, index) => {
    // A refreshed wiki graph is ranked by outlinks. A pin must follow its
    // page, not whichever page happens to occupy its previous array slot.
    const page =
      entity.slug && !kind
        ? 'page:' + JSON.stringify([entity.type, entity.slug])
        : ''
    const key = page && !entries.has(page) ? page : 'node-' + index
    const name = entityName(entity, unnamed)
    const description = entity.description
    entries.set(key, { ...entity, name, description })
    if (!kind) {
      // Wiki relationships use page slugs. A missing slug must never fall
      // back to the title or storage ID of an unrelated page in this slice.
      if (entity.slug && entity.type)
        add(keys, JSON.stringify([entity.type, entity.slug]), key)
    } else {
      if (entity.id || entity.slug) add(keys, entity.id || entity.slug!, key)
      if (entity.name) add(names, entity.name, key)
    }
    data.nodes.push({
      id: key,
      label: name,
      type: entity.type ?? '',
      properties: { description, weight: entity.weight },
    })
  })
  const parents = new Map<string, string>()
  const children = new Map<string, string[]>()
  const resolve = (key: string) =>
    keys.has(key) ? keys.get(key) : names.get(key)
  graph.relations.forEach((relation, index) => {
    const source = resolve(
      kind
        ? relation.from
        : JSON.stringify([relation.from_type, relation.from]),
    )
    const target = resolve(
      kind ? relation.to : JSON.stringify([relation.to_type, relation.to]),
    )
    if (!source || !target || source === target) return
    if (
      (attach &&
        !attach(
          source,
          target,
          kind === 'session_essence' && relation.type === 'mentions'
            ? 'has_branch'
            : relation.type,
        )) ||
      (kind === 'tree' && relation.type !== 'child') ||
      (kind === 'page_index' && relation.type !== 'include')
    )
      return
    data.edges.push({
      id: 'edge-' + index,
      source,
      target,
      label: relation.type ?? '',
      properties: { description: relation.description },
    })
    parents.set(target, source)
    const row = children.get(source) ?? []
    row.push(target)
    children.set(source, row)
  })
  // Traversal must terminate on cycles, orphaned nodes and deep documents.
  const order: { key: string; depth: number }[] = []
  const seen = new Set<string>()
  const all = [...entries.keys()]
  const roots = all.filter((key) => !parents.has(key))
  const stack = [...roots, ...all].reverse().map((key) => ({ key, depth: 0 }))
  while (stack.length) {
    const item = stack.pop()!
    if (seen.has(item.key)) continue
    seen.add(item.key)
    order.push(item)
    const next = children.get(item.key)
    if (next)
      for (let i = next.length - 1; i >= 0; i--)
        stack.push({ key: next[i], depth: item.depth + 1 })
  }
  return { data, entries, order, children, parents }
}
