import {
  useEffect,
  useEffectEvent,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react'
import { flushSync } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { TableProperties } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip } from '@/components/ui/tooltip'
import { isEditableKeyboardTarget } from '@/lib/commands/keyboard'
import { useResolvedAppearance } from '@/themes'
import type { KnowledgeGraph } from '@/types/api'
import { withNames } from '../graph-text'
import { useGraphExplorer } from '../hooks'
import { EntityList } from './entity-list'
import { ForceGraph, type ForceGraphHandle } from './force-graph'
import { GraphControls } from './graph-controls'
import { GraphLegend } from './graph-legend'
import { buildTypeLooks } from './graph-node-colors'
import { GraphSearch } from './graph-search'
import { GraphSidePanel } from './graph-side-panel'
import '../graph.css'

interface GraphExplorerProps {
  data: KnowledgeGraph
  knowledgeBaseId: string
}

/** The graph with everything to find one's way in it: search, legend, a list
 * of the entities, and the details of whatever is selected in any of them. */
export function GraphExplorer({
  data: extracted,
  knowledgeBaseId,
}: GraphExplorerProps) {
  const { t } = useTranslation()
  const unnamed = t('knowledge.graph.unnamed')
  const data = useMemo(
    () => withNames(extracted, unnamed),
    [extracted, unnamed],
  )
  const explorer = useGraphExplorer(data)
  const { index, selection, hiddenTypes, selectNode, selectEdge, back, clear } =
    explorer
  const [listOpen, setListOpen] = useState(false)
  const { resolvedMode: theme, preset } = useResolvedAppearance()
  const looks = useMemo(
    () =>
      buildTypeLooks(
        index.types.map(({ type }) => type),
        theme,
        preset,
      ),
    [index, theme, preset],
  )
  const rootRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const areaRef = useRef<HTMLDivElement>(null)
  const graphRef = useRef<ForceGraphHandle>(null)
  const panelId = useId()
  const noteId = useId()

  // The details are read next. A click in the graph leaves the focus there.
  const toDetails = useRef(false)
  const openEntity = (id: string) => {
    toDetails.current = true
    selectNode(id)
  }
  const openRelation = (id: string) => {
    toDetails.current = true
    selectEdge(id)
  }
  useEffect(() => {
    if (toDetails.current)
      document.getElementById(panelId)?.focus({ preventScroll: true })
    toDetails.current = false
  }, [selection, panelId])

  const focusGraph = () => rootRef.current?.focus({ preventScroll: true })
  // Back to where the details were opened from, as far as it is still there.
  const returnTo = useRef<string | null>(null)
  const close = () => {
    returnTo.current = selection?.id ?? null
    clear()
  }
  useEffect(() => {
    const id = returnTo.current
    if (selection || id === null) return
    returnTo.current = null
    const row = rootRef.current?.querySelector<HTMLElement>(
      `[data-entity="${CSS.escape(id)}"]`,
    )
    if (row) row.focus()
    else focusGraph()
  }, [selection])

  const closeList = () => {
    setListOpen(false)
    focusGraph()
  }
  // In a narrow graph the details take the place of the list (graph.css), so
  // whoever asks for the list then gets it by leaving the details.
  const isListCovered = () => {
    const list = rootRef.current?.querySelector('.kg-list')
    return !!list && getComputedStyle(list).display === 'none'
  }
  const toggleList = () => {
    if (!listOpen) flushSync(() => setListOpen(true))
    else if (!isListCovered()) return setListOpen(false)
    if (isListCovered()) clear()
  }

  const focusSearch = () => {
    searchRef.current?.focus()
    searchRef.current?.select()
  }
  const onSlash = useEffectEvent((event: KeyboardEvent) => {
    if (
      event.key !== '/' ||
      event.defaultPrevented ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      isEditableKeyboardTarget(event.target) ||
      (event.target instanceof Element &&
        event.target.closest('[role="dialog"], [role="menu"]'))
    )
      return
    event.preventDefault()
    focusSearch()
  })
  useEffect(() => {
    const listener = (event: KeyboardEvent) => onSlash(event)
    document.addEventListener('keydown', listener)
    return () => document.removeEventListener('keydown', listener)
  }, [])

  const onKeyDown = (event: ReactKeyboardEvent) => {
    if (event.defaultPrevented || event.altKey) return
    if (event.key.toLowerCase() === 'f' && (event.ctrlKey || event.metaKey)) {
      // The browser cannot find what is drawn on a canvas.
      event.preventDefault()
      focusSearch()
    } else if (event.key === 'Escape' && (selection || listOpen)) {
      event.preventDefault()
      if (selection) close()
      else closeList()
    }
  }

  const listLabel = listOpen
    ? t('knowledge.graph.list.close')
    : t('knowledge.graph.list.open')

  return (
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions
    <div
      ref={rootRef}
      className="kg"
      tabIndex={-1}
      onKeyDown={onKeyDown}
      onPointerDown={(event) => {
        // The canvas takes no focus itself, and the keys should work there.
        if (event.target instanceof HTMLCanvasElement) focusGraph()
      }}
    >
      <ForceGraph
        ref={graphRef}
        data={data}
        selection={selection}
        hiddenTypes={hiddenTypes}
        areaRef={areaRef}
        label={t('knowledge.graph.canvasLabel', {
          nodes: index.nodes.size,
          edges: index.edges.size,
        })}
        onNodeClick={selectNode}
        onEdgeClick={selectEdge}
        onCanvasClick={clear}
      />
      <div
        className="kg-overlay"
        data-list={listOpen || undefined}
        data-detail={selection ? true : undefined}
        data-partial={index.partial || undefined}
      >
        <div className="kg-side">
          <GraphSearch
            ref={searchRef}
            index={index}
            looks={looks}
            describedBy={index.partial ? noteId : undefined}
            onPick={openEntity}
            onLeave={focusGraph}
            actions={
              <Tooltip content={listLabel}>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-expanded={listOpen}
                  aria-label={listLabel}
                  className={listOpen ? 'bg-accent-soft text-accent-fg' : ''}
                  onClick={toggleList}
                >
                  <TableProperties aria-hidden="true" />
                </Button>
              </Tooltip>
            }
          />
          {index.partial && (
            <p id={noteId} className="kg-note">
              {t('knowledge.graph.partial', {
                nodes: index.nodes.size,
                edges: index.edges.size,
              })}
            </p>
          )}
          {listOpen && (
            <EntityList
              index={index}
              looks={looks}
              hiddenTypes={hiddenTypes}
              selectedId={selection?.type === 'node' ? selection.id : undefined}
              onSelect={openEntity}
              onClose={closeList}
            />
          )}
        </div>
        {selection && (
          <GraphSidePanel
            panelId={panelId}
            selection={selection}
            data={data}
            index={index}
            looks={looks}
            knowledgeBaseId={knowledgeBaseId}
            onOpenEntity={openEntity}
            onOpenRelation={openRelation}
            onBack={
              back &&
              (() => {
                toDetails.current = true
                back()
              })
            }
            onClose={close}
          />
        )}
        <div className="kg-stage">
          <div ref={areaRef} className="kg-free" />
          <GraphLegend
            types={index.types}
            looks={looks}
            hidden={hiddenTypes}
            onToggle={explorer.toggleType}
            onShowAll={explorer.showAllTypes}
            onHideAll={explorer.hideAllTypes}
          />
          <GraphControls graphRef={graphRef} fullscreenTargetRef={rootRef} />
        </div>
      </div>
    </div>
  )
}
