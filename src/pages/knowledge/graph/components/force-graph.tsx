import {
  useEffect,
  useEffectEvent,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type Ref,
  type RefObject,
} from 'react'
import { motionDuration } from '@/lib/motion-duration'
import { useResolvedAppearance } from '@/themes'
import type { KnowledgeGraph } from '@/types/api'
import type { Area } from '../camera-view'
import { buildGraphRenderData } from '../graph-data'
import { indexGraph } from '../graph-index'
import { isDirected } from '../graph-text'
import { numberElements } from '../numbered-graph'
import type { GraphSelection } from '../types'
import { detectLayoutMode } from '../utils'
import { buildTypeLooks } from './graph-node-colors'
import { buildGraphOptions, type LabelState } from './graph-options'
import { GraphStage, type Arrangement } from './graph-stage'
import { GraphTooltip, type GraphTooltipData } from './graph-tooltip'

const NO_TYPES: ReadonlySet<string> = new Set()
/** Free space around the graph where nothing says what is covered. */
const PADDING = 40
const ZOOM_STEP = 1.3

export interface ForceGraphHandle {
  zoomIn: () => void
  zoomOut: () => void
  fitView: () => void
}

interface ForceGraphProps {
  ref?: Ref<ForceGraphHandle>
  data: KnowledgeGraph
  /**
   * Stays lit with its neighbours while the rest is dimmed. The camera flies
   * to a new one, unless it was clicked in the graph and is in sight already.
   */
  selection: GraphSelection | null
  onNodeClick: (nodeId: string) => void
  onEdgeClick: (edgeId: string) => void
  onCanvasClick: () => void
  /** Entities of these types are left out, with their relations. */
  hiddenTypes?: ReadonlySet<string>
  /** Lies over the part of the canvas that no panel covers. */
  areaRef?: RefObject<HTMLElement | null>
  /** Names the picture. Give the way in for the keyboard next to it. */
  label?: string
}

function areaIn(container: HTMLElement, element?: HTMLElement | null): Area {
  const outer = container.getBoundingClientRect()
  if (!element)
    return {
      left: PADDING,
      top: PADDING,
      width: outer.width - 2 * PADDING,
      height: outer.height - 2 * PADDING,
    }
  const inner = element.getBoundingClientRect()
  return {
    left: inner.left - outer.left,
    top: inner.top - outer.top,
    width: inner.width,
    height: inner.height,
  }
}

export function ForceGraph({
  ref,
  data,
  selection,
  onNodeClick,
  onEdgeClick,
  onCanvasClick,
  hiddenTypes = NO_TYPES,
  areaRef,
  label,
}: ForceGraphProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<GraphStage | null>(null)
  const arrangementRef = useRef<Arrangement | null>(null)
  const clickedRef = useRef<string | null>(null)
  const [tooltip, setTooltip] = useState<GraphTooltipData | null>(null)
  const { resolvedMode: theme, preset, reducedMotion } = useResolvedAppearance()
  const numbers = useMemo(() => numberElements(data), [data])
  const index = useMemo(() => indexGraph(numbers.data), [numbers])
  const looks = useMemo(
    () =>
      buildTypeLooks(
        index.types.map(({ type }) => type),
        theme,
        preset,
      ),
    [index, theme, preset],
  )

  const click = useEffectEvent((id: string, report: (id: string) => void) => {
    clickedRef.current = id
    report(id)
  })
  const clickNode = useEffectEvent((id: string) => click(id, onNodeClick))
  const clickEdge = useEffectEvent((id: string) => click(id, onEdgeClick))
  const clickCanvas = useEffectEvent(onCanvasClick)
  const restore = useEffectEvent((stage: GraphStage) => {
    stage.hideTypes(hiddenTypes)
    stage.select(selection)
  })

  useEffect(() => {
    const container = containerRef.current
    const { data } = numbers
    if (!container || !data.nodes.length) return
    const layoutMode = detectLayoutMode(data)
    const labels: LabelState = { scale: 1, nodes: new Set(), edges: false }
    const previous = arrangementRef.current
    const stage = new GraphStage(container, {
      numbers,
      index,
      graphData: buildGraphRenderData(
        data,
        layoutMode,
        (type) => looks.get(type)?.shape ?? 'circle',
      ),
      options: buildGraphOptions({
        theme,
        preset,
        looks,
        labels,
        layoutMode,
        directed: isDirected(data),
        duration: reducedMotion ? 0 : motionDuration('--motion-panel'),
      }),
      labels,
      arrangement: previous?.data === data ? previous : null,
      area: () => areaIn(container, areaRef?.current),
      // It covers more ground than a page change.
      flight: () => motionDuration('--motion-page') * 1.8,
      onNodeClick: (id) => clickNode(id),
      onEdgeClick: (id) => clickEdge(id),
      onCanvasClick: () => clickCanvas(),
      onTooltip: setTooltip,
    })
    stageRef.current = stage
    restore(stage)
    const observer = new ResizeObserver(() => stage.resize())
    observer.observe(container)
    if (areaRef?.current) observer.observe(areaRef.current)
    return () => {
      observer.disconnect()
      arrangementRef.current = stage.leave()
      stageRef.current = null
      setTooltip(null)
    }
  }, [numbers, index, looks, theme, preset, reducedMotion, areaRef])

  useEffect(() => {
    stageRef.current?.hideTypes(hiddenTypes)
  }, [hiddenTypes])

  useEffect(() => {
    const stage = stageRef.current
    const clicked = clickedRef.current
    clickedRef.current = null
    if (!stage) return
    stage.select(selection)
    if (selection && selection.id === clicked) stage.keepSelectionVisible()
    else stage.showSelection()
  }, [selection])

  useImperativeHandle(
    ref,
    () => ({
      zoomIn: () => stageRef.current?.zoomBy(ZOOM_STEP),
      zoomOut: () => stageRef.current?.zoomBy(1 / ZOOM_STEP),
      fitView: () => stageRef.current?.showAll(),
    }),
    [],
  )

  return (
    <div className="relative h-full w-full">
      <div
        ref={containerRef}
        role={label ? 'img' : undefined}
        aria-label={label}
        className="size-full"
      />
      <GraphTooltip data={tooltip} />
    </div>
  )
}
