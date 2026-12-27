import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { useTranslation } from 'react-i18next'
import type { CompilationGraph } from '@/api/knowledge-compilation'
import { SelectWithSearch } from '@/components/ui/select-with-search'
import { cn } from '@/lib/utils'
import { Links } from './common'
import { MindMap } from './mind-map'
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
  const [picked, select] = useState('')
  const tree = useMemo(
    () => indexGraph(graph, kind, unnamed),
    [graph, kind, unnamed],
  )
  const { entries, order, data } = tree
  const selected = entries.has(picked) ? picked : ''
  const current = entries.get(selected)
  const selectedRow = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    selectedRow.current?.scrollIntoView?.({
      block: 'nearest',
      inline: 'nearest',
    })
  }, [selected])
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
  const renderType = (entity: Entity) => {
    const type = entity.type?.trim()
    if (kind !== 'page_index' || !type) return null
    const label =
      type === 'title'
        ? t('knowledge.compilation.pageIndexHeading')
        : type === 'fact'
          ? t('knowledge.compilation.pageIndexFact')
          : type === 'conclusion'
            ? t('knowledge.compilation.pageIndexConclusion')
            : type
    return (
      <span
        className={cn(
          'max-w-full rounded-radius-sm px-space-xs py-space-2xs text-xs font-medium wrap-anywhere',
          type === 'title'
            ? 'bg-accent-soft text-accent-fg'
            : 'bg-sunken text-fg-muted',
        )}
      >
        {label}
      </span>
    )
  }
  const hierarchy = kind === 'tree' || kind === 'page_index'
  const timeline = kind === 'timeline'
  const mindMap = kind === 'mind_map' || kind === 'session_essence'
  if (!data.nodes.length) return <Links graph={graph} />
  return (
    <div className="grid min-w-0 gap-space-sm">
      <SelectWithSearch
        value={selected}
        ariaLabel={t('knowledge.compilation.findNode')}
        placeholder={t('knowledge.compilation.findNode')}
        allowClear
        onChange={select}
        options={data.nodes.map((node) => ({
          value: node.id,
          label: node.label,
          keywords: entries.get(node.id)?.aliases,
        }))}
      />
      {mindMap ? (
        <MindMap tree={tree} selected={selected} select={select} />
      ) : timeline || hierarchy ? (
        <ol
          className="max-h-80 overflow-auto p-space-xs"
          aria-label={t(
            timeline
              ? 'knowledge.compilation.timeline'
              : 'knowledge.compilation.outline',
          )}
        >
          {order.map(({ key, depth }) => {
            const entity = entries.get(key)!
            const badge = renderType(entity)
            const timestamp = timeline && entity.type === 'timestamp'
            return (
              <li
                key={key}
                className={cn(
                  'relative py-space-2xs',
                  timeline
                    ? 'pl-6 before:absolute before:inset-y-0 before:left-2 before:w-px before:bg-line first:before:top-1/2 last:before:bottom-1/2'
                    : 'border-l border-line pl-space-sm',
                )}
                style={
                  hierarchy
                    ? { marginInlineStart: Math.min(depth, 8) + 'rem' }
                    : undefined
                }
              >
                {timeline && (
                  <span
                    aria-hidden
                    className={cn(
                      'absolute top-1/2 left-2 -translate-y-1/2 rounded-full',
                      timestamp
                        ? 'size-3 -translate-x-1/2 bg-accent-solid ring-4 ring-accent-soft'
                        : 'h-px w-4 bg-line',
                    )}
                  />
                )}
                <button
                  type="button"
                  ref={key === selected ? selectedRow : undefined}
                  aria-pressed={key === selected}
                  onClick={() => select(key)}
                  className={cn(
                    'w-full cursor-pointer rounded-radius-sm px-space-xs text-left break-words focus-ring hover:bg-fill-hover aria-pressed:bg-accent-soft',
                    timeline && 'min-h-9 py-space-xs',
                    badge &&
                      'flex min-h-9 flex-wrap items-center gap-x-space-sm gap-y-space-2xs py-space-2xs wrap-anywhere',
                    badge && entity.type?.trim() === 'title' && 'font-medium',
                    timestamp && 'text-accent-fg tabular-nums',
                    timeline &&
                      !timestamp &&
                      'rounded-radius-md border border-line px-space-sm aria-pressed:border-line-focus',
                  )}
                >
                  {timestamp ? <strong>{entity.name}</strong> : entity.name}
                  {badge}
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
          <div className="flex min-w-0 flex-wrap items-center gap-space-sm wrap-anywhere">
            <strong>{current.name}</strong>
            {renderType(current)}
          </div>
          {current.description && (
            <p className="whitespace-pre-wrap">{current.description}</p>
          )}
          {(!mindMap || !!current.source_chunk_ids?.length) && details(current)}
        </div>
      )}
      <Links
        graph={mindMap ? { ...graph, entities: [...entries.values()] } : graph}
      />
    </div>
  )
}
