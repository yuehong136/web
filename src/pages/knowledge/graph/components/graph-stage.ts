import { CustomEvent } from '@antv/g'
import {
  Graph,
  GraphEvent,
  type GraphOptions,
  type IElementEvent,
} from '@antv/g6'
import type { KnowledgeGraph } from '@/types/api'
import type { Area } from '../camera-view'
import { litBy, type GraphIndex } from '../graph-index'
import { chooseLabels, type LabelCandidate } from '../label-choice'
import type { NumberedGraph } from '../numbered-graph'
import type { GraphSelection } from '../types'
import { GraphCamera, type Shot } from './graph-camera'
import type { LabelState } from './graph-options'
import { getGraphTooltipData, type GraphTooltipData } from './graph-tooltip'
import { highlightsFor, statePatch } from './selection-state'

/** Every relation carries its name from this scale on. */
const EDGE_LABEL_ZOOM = 1.2
/** Labels follow the camera this often, in milliseconds. */
const LABEL_INTERVAL = 90
const SETTLING_LABEL_INTERVAL = 240

/** A drawn graph, to go on with the same one in other colours. */
export interface Arrangement {
  data: KnowledgeGraph
  positions: ReadonlyMap<string, { x: number; y: number }>
  settled: boolean
  shot: Shot
}

interface StageOptions {
  /** Callers name an element by its ID. On the stage, and so in `index` and
   * `graphData`, it goes by its number. */
  numbers: NumberedGraph
  index: GraphIndex
  graphData: NonNullable<GraphOptions['data']>
  options: GraphOptions
  labels: LabelState
  arrangement: Arrangement | null
  area: () => Area
  /** Length of a camera flight, in milliseconds. */
  flight: () => number
  onNodeClick: (id: string) => void
  onEdgeClick: (id: string) => void
  onCanvasClick: () => void
  onTooltip: (tooltip: GraphTooltipData | null) => void
}

/**
 * One drawn graph. The layout plays for seconds, so nothing here waits for it:
 * the camera follows, and selecting, hiding and zooming work from the first
 * frame.
 */
export class GraphStage {
  private readonly container: HTMLElement
  private readonly graph: Graph
  private readonly camera: GraphCamera
  private ready = false
  private focusOnStart = false
  private settled = false
  private leaving = false
  private selection: GraphSelection | null = null
  private hidden: ReadonlySet<string> = new Set()
  private labelTimer = 0
  private revision = 0

  constructor(
    container: HTMLElement,
    private readonly props: StageOptions,
  ) {
    const { arrangement, options, graphData, labels } = props
    this.container = container
    const graph = new Graph({
      ...options,
      container,
      ...(arrangement?.settled && { layout: undefined }),
      data: arrangement
        ? {
            ...graphData,
            nodes: graphData.nodes?.map((node) => ({
              ...node,
              style: { ...node.style, ...arrangement.positions.get(node.id) },
            })),
          }
        : graphData,
    })
    this.graph = graph
    this.camera = new GraphCamera(graph, {
      area: props.area,
      duration: props.flight,
      shot: arrangement?.shot,
    })
    labels.scale = 1

    graph.once(GraphEvent.BEFORE_RENDER, () =>
      // Right after this event the elements are drawn and the layout begins.
      queueMicrotask(this.start),
    )
    graph.on(GraphEvent.AFTER_LAYOUT, this.settle)
    graph.on(GraphEvent.AFTER_TRANSFORM, this.scheduleLabels)
    graph.on(GraphEvent.BEFORE_TRANSFORM, () => {
      if (this.ready && !this.camera.moving) this.camera.release()
    })
    graph.on('node:dragstart', this.camera.release)
    graph.on('combo:dragstart', this.camera.release)

    const click = (event: IElementEvent, report: (id: string) => void) => {
      props.onTooltip(null)
      report(props.numbers.idOf(String(event.target.id)))
    }
    graph.on('node:click', (event: IElementEvent) =>
      click(event, props.onNodeClick),
    )
    graph.on('edge:click', (event: IElementEvent) =>
      click(event, props.onEdgeClick),
    )
    graph.on('canvas:click', (event: IElementEvent) => {
      if (!event.target?.id) click(event, props.onCanvasClick)
    })

    const showTooltip = (event: IElementEvent) =>
      props.onTooltip(getGraphTooltipData(graph, event, container))
    const hideTooltip = () => props.onTooltip(null)
    for (const type of ['node', 'edge', 'combo']) {
      graph.on(`${type}:pointerover`, showTooltip)
      graph.on(`${type}:pointermove`, showTooltip)
    }
    graph.on('canvas:pointermove', hideTooltip)
    graph.on('node:drag', hideTooltip)
    container.addEventListener('pointerleave', this.leaveCanvas)

    void graph.render().then(this.settle).catch(this.report)
  }

  select(selection: GraphSelection | null) {
    this.selection = selection && this.props.numbers.numbered(selection)
    if (!this.selection) this.focusOnStart = false
    if (this.ready) this.redraw(this.updateLabels())
  }

  /** Brings the selection and its neighbours into view. */
  showSelection() {
    if (!this.selection) return
    // The picker can select a node before the lazy canvas has a viewport.
    // Keep the intent only. The current selection may change before start.
    if (!this.ready) {
      this.focusOnStart = true
      return
    }
    this.camera.showAround(litBy(this.props.index, this.selection).nodes)
  }

  /** The selection was clicked where it is, so the view stays if it can. */
  keepSelectionVisible() {
    if (this.selection?.type === 'node') this.camera.reveal(this.selection.id)
  }

  hideTypes(hidden: ReadonlySet<string>) {
    this.hidden = hidden
    if (!this.ready) return
    const patch: Record<string, 'visible' | 'hidden'> = {}
    const put = (id: string, visible: boolean) => {
      const next = visible ? 'visible' : 'hidden'
      const { style } = this.graph.getElementData(id)
      if ((style?.visibility ?? 'visible') !== next) patch[id] = next
    }
    const { nodes, edges } = this.props.numbers.data
    nodes.forEach(({ id }) => put(id, this.isShown(id)))
    edges.forEach(({ id, source, target }) =>
      put(id, this.isShown(source) && this.isShown(target)),
    )
    if (!Object.keys(patch).length) return
    this.graph.setElementVisibility(patch, this.settled).catch(this.report)
    this.redraw(this.updateLabels())
    this.camera.adjust()
  }

  zoomBy(by: number) {
    this.camera.zoomBy(by)
  }

  showAll() {
    this.camera.showAll()
  }

  resize() {
    if (!this.ready) return
    this.graph.resize()
    this.camera.adjust()
  }

  /** Takes the graph away. What it returns can bring it back as it was. */
  leave(): Arrangement | null {
    const { data } = this.props.numbers
    const arrangement = this.ready
      ? {
          data,
          positions: new Map(
            this.graph
              .getNodeData()
              .map(({ id, style }) => [
                id,
                { x: Number(style?.x), y: Number(style?.y) },
              ]),
          ),
          settled: this.settled,
          shot: this.camera.shot(),
        }
      : null
    window.clearTimeout(this.labelTimer)
    this.container.removeEventListener('pointerleave', this.leaveCanvas)
    this.camera.destroy()
    this.leaving = true
    if (this.ready) this.graph.destroy()
    return arrangement
  }

  /**
   * G6 only lets go of what is under the pointer when the pointer moves on
   * within the graph, not when it goes from there to a panel. So it is told of
   * a move to where nothing is.
   */
  private leaveCanvas = () => {
    if (!this.ready) return
    this.graph
      .getCanvas()
      .document.dispatchEvent(new CustomEvent('pointermove'))
  }

  private start = () => {
    // Before this point G6 cannot be destroyed without an error.
    if (this.leaving) {
      this.graph.destroy()
      return
    }
    this.ready = true
    // G6 puts each of its layers first in the tab order of the whole page.
    for (const canvas of this.container.querySelectorAll('canvas'))
      canvas.removeAttribute('tabindex')
    this.hideTypes(this.hidden)
    this.redraw(this.updateLabels())
    this.camera.start(!this.props.arrangement?.settled)
    if (this.focusOnStart) {
      this.focusOnStart = false
      this.showSelection()
    }
    this.scheduleLabels()
  }

  private settle = () => {
    if (this.settled || !this.ready || this.leaving) return
    this.settled = true
    this.camera.start(false)
    this.redraw(this.updateLabels())
  }

  private isShown = (id: string) =>
    !this.hidden.has(this.props.index.nodes.get(id)?.type ?? '')

  private scheduleLabels = () => {
    if (this.labelTimer || !this.ready || this.leaving) return
    this.labelTimer = window.setTimeout(
      () => {
        this.labelTimer = 0
        const changed = this.updateLabels()
        // The layout redraws everything on each of its steps anyway.
        if (this.settled) this.redraw(changed)
        else this.scheduleLabels()
      },
      this.settled ? LABEL_INTERVAL : SETTLING_LABEL_INTERVAL,
    )
  }

  /** Chooses the labels for the current view and returns whose have changed. */
  private updateLabels(): string[] {
    const { index, labels, numbers } = this.props
    const zoom = this.graph.getZoom()
    const lit = this.selection && litBy(index, this.selection).nodes
    const rank = (id: string) =>
      (id === this.selection?.id ? 1e6 : 0) +
      (labels.nodes.has(id) ? 0.5 : 0) +
      (index.relations.get(id)?.length ?? 0)
    const candidates = this.graph
      .getNodeData()
      .filter(({ id }) => this.isShown(id) && (!lit || lit.has(id)))
      .map(({ id, style, data: node }): LabelCandidate => ({
        id,
        text: String(node?.label ?? ''),
        x: Number(style?.x),
        y: Number(style?.y),
        r: Number(node?.size) / 2,
      }))
      .sort((a, b) => rank(b.id) - rank(a.id))
    const nodes = chooseLabels(candidates, zoom)
    const scale = 1 / zoom
    const resized = Math.abs(scale / labels.scale - 1) > 0.02
    const edges = zoom >= EDGE_LABEL_ZOOM
    const isHovered = (id: string) =>
      this.graph.getElementState(id).includes('active')
    const changed = [
      ...[...nodes].filter((id) => resized || !labels.nodes.has(id)),
      ...(resized
        ? [...index.nodes.keys()].filter(
            (id) => !nodes.has(id) && !labels.nodes.has(id) && isHovered(id),
          )
        : []),
      ...[...labels.nodes].filter((id) => !nodes.has(id)),
      ...(resized || edges !== labels.edges
        ? numbers.data.edges.map(({ id }) => id)
        : []),
    ]
    Object.assign(labels, {
      nodes,
      edges,
      scale: resized ? scale : labels.scale,
    })
    return changed
  }

  /** Draws the states of the selection, and these elements in any case. */
  private redraw(changed: readonly string[]) {
    const { graph } = this
    const { index, numbers } = this.props
    if (graph.destroyed) return
    const lit = this.selection && litBy(index, this.selection)
    const patch = statePatch(
      [...index.nodes.keys(), ...index.edges.keys()],
      highlightsFor(numbers.data, this.selection, lit),
      (id) => graph.getElementState(id),
    )
    // G6 only redraws elements whose data differ.
    const touch = (id: string) => ({ id, data: { revision: this.revision } })
    this.revision += 1
    graph.updateNodeData(changed.filter((id) => index.nodes.has(id)).map(touch))
    graph.updateEdgeData(changed.filter((id) => index.edges.has(id)).map(touch))
    graph.setElementState(patch, false).catch(this.report)
  }

  private report = (error: unknown) => {
    if (!this.graph.destroyed && !this.leaving) console.error(error)
  }
}
