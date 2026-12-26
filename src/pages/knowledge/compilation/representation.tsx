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
import { SelectWithSearch } from '@/components/ui/select-with-search'
import { Links } from './common'
import { indexGraph } from './representation-data'

const ForceGraph = lazy(() =>
  import('../graph/components/force-graph').then(({ ForceGraph }) => ({
    default: ForceGraph,
  })),
)
type Entity = CompilationGraph['entities'][number]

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
              label={t('knowledge.graph.canvasLabel', {
                nodes: data.nodes.length,
                edges: data.edges.length,
              })}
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
