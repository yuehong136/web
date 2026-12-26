import {
  lazy,
  Suspense,
  useCallback,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { useTranslation } from 'react-i18next'
import type { CompilationGraph } from '@/api/knowledge-compilation'
import type { KnowledgeGraph } from '@/types/api'
import { SelectWithSearch } from '@/components/ui/select-with-search'
import { entityName, Links } from './common'

const ForceGraph = lazy(() =>
  import('../graph/components/force-graph').then(({ ForceGraph }) => ({
    default: ForceGraph,
  })),
)
type Entity = CompilationGraph['entities'][number]

// Keep dataset slugs and source IDs intact. Repeated headings are separate
// entries. An ambiguous name-only edge cannot identify a specific heading.
function indexGraph(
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
  graph.entities.forEach((entity, index) => {
    const key = 'node-' + index
    const name = entityName(entity, unnamed)
    entries.set(key, { ...entity, name })
    if (entity.id || entity.slug) add(keys, entity.id || entity.slug!, key)
    if (entity.name) add(names, entity.name, key)
    data.nodes.push({
      id: key,
      label: name,
      type: entity.type ?? '',
      properties: { description: entity.description },
    })
  })
  const incoming = new Set<string>()
  const children = new Map<string, string[]>()
  const resolve = (key: string) =>
    keys.has(key) ? keys.get(key) : names.get(key)
  graph.relations.forEach((relation, index) => {
    const source = resolve(relation.from)
    const target = resolve(relation.to)
    if (!source || !target || source === target) return
    if (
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
    incoming.add(target)
    const row = children.get(source) ?? []
    row.push(target)
    children.set(source, row)
  })
  // Traversal must terminate on cycles, orphaned nodes and deep documents.
  const order: { key: string; depth: number }[] = []
  const seen = new Set<string>()
  const all = [...entries.keys()]
  const roots = all.filter((key) => !incoming.has(key))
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
  return { data, entries, order }
}

export function Representation({
  graph,
  kind,
  details,
}: {
  graph: CompilationGraph
  kind?: string
  details: (entity: Entity) => ReactNode
}) {
  const { t } = useTranslation()
  const unnamed = t('knowledge.graph.unnamed')
  const [selected, select] = useState('')
  const { entries, order, data } = useMemo(
    () => indexGraph(graph, kind, unnamed),
    [graph, kind, unnamed],
  )
  const current = entries.get(selected)
  const selection = useMemo(
    () => (selected ? { type: 'node' as const, id: selected } : null),
    [selected],
  )
  const clear = useCallback(() => select(''), [])
  const edge = useCallback(
    (id: string) => {
      const link = data.edges.find((e) => e.id === id)
      if (link) select(link.target)
    },
    [data],
  )
  const hierarchy = kind === 'tree' || kind === 'page_index'
  const timeline = kind === 'timeline'
  if (!data.nodes.length) return <Links graph={graph} />
  return (
    <div className="grid min-w-0 gap-space-sm">
      <SelectWithSearch
        value={current ? selected : ''}
        ariaLabel={t('knowledge.compilation.findNode')}
        placeholder={t('knowledge.compilation.findNode')}
        allowClear
        onChange={select}
        options={data.nodes.map((node) => ({
          value: node.id,
          label: node.label,
        }))}
      />
      {timeline || hierarchy ? (
        <ol
          className="max-h-64 overflow-auto pl-space-sm"
          aria-label={t(
            timeline
              ? 'knowledge.compilation.timeline'
              : 'knowledge.compilation.outline',
          )}
        >
          {order.map(({ key, depth }) => {
            const entity = entries.get(key)!
            return (
              <li
                key={key}
                className="relative border-l border-line py-space-2xs pl-space-sm"
                style={
                  hierarchy
                    ? { marginInlineStart: Math.min(depth, 8) + 'rem' }
                    : undefined
                }
              >
                {timeline && (
                  <span
                    aria-hidden
                    className="absolute top-space-sm left-0 size-2 -translate-x-1/2 rounded-full bg-accent-fg"
                  />
                )}
                <button
                  type="button"
                  aria-pressed={key === selected}
                  onClick={() => select(key)}
                  className="w-full cursor-pointer rounded-radius-sm px-space-xs text-left break-words focus-ring hover:bg-fill-hover aria-pressed:bg-accent-soft"
                >
                  {entity.type === 'timestamp' ? (
                    <strong>{entity.name}</strong>
                  ) : (
                    entity.name
                  )}
                </button>
              </li>
            )
          })}
        </ol>
      ) : (
        <div className="h-80 min-w-0 overflow-hidden rounded-radius-md border border-line">
          <Suspense fallback={t('knowledge.common.loading')}>
            <ForceGraph
              data={data}
              selection={selection}
              onNodeClick={select}
              onCanvasClick={clear}
              onEdgeClick={edge}
            />
          </Suspense>
        </div>
      )}
      {current && (
        <div key={selected} className="grid min-w-0 gap-space-sm break-words">
          <strong>{current.name}</strong>
          {current.description && (
            <p className="whitespace-pre-wrap">{current.description}</p>
          )}
          {details(current)}
        </div>
      )}
      <Links graph={graph} />
    </div>
  )
}
