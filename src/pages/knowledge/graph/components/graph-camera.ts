import type { Graph } from '@antv/g6'
import {
  between,
  boxOf,
  bringInto,
  fitTo,
  type Area,
  type Box,
  type View,
} from '../camera-view'

const FIT_MAX_ZOOM = 1.25
/** Around what the camera shows, in the units of the graph. */
const MARGIN = 24

type Subject =
  | { kind: 'all' }
  | { kind: 'around'; ids: ReadonlySet<string> }
  | { kind: 'reveal'; id: string }
  | { kind: 'zoom'; by: number }

/** Where a camera was and what it was showing, for another to go on. */
export interface Shot {
  view: View
  subject: Subject | null
}

interface CameraOptions {
  area: () => Area
  /** Length of a flight. Zero goes straight there. */
  duration: () => number
  /** Where to begin, if not with everything in view. */
  shot?: Shot
}

const ease = (t: number) => 1 - (1 - t) ** 3

/**
 * Keeps its subject in view until someone takes over with the mouse or by
 * touch: the subject moves while the layout settles, and the area changes when
 * a panel opens. A flight can start at any time and lands on where the
 * subject is by then.
 */
export class GraphCamera {
  private subject: Subject | null
  private flight: { from: View; start: number } | null = null
  private frame = 0
  private settling = false
  /** The view is changing because of the camera, not of a gesture. */
  moving = false

  constructor(
    private readonly graph: Graph,
    private readonly options: CameraOptions,
  ) {
    this.subject = options.shot ? options.shot.subject : { kind: 'all' }
  }

  /** The graph is drawn, and its layout is running or has come to rest. */
  start(settling: boolean) {
    this.settling = settling
    const { shot } = this.options
    if (shot) {
      this.options.shot = undefined
      this.apply(shot.view)
    }
    this.refresh()
  }

  shot(): Shot {
    const once =
      this.subject?.kind === 'zoom' || this.subject?.kind === 'reveal'
    return { view: this.view(), subject: once ? null : this.subject }
  }

  showAll() {
    this.fly({ kind: 'all' })
  }

  showAround(ids: ReadonlySet<string>) {
    this.fly({ kind: 'around', ids })
  }

  /** Moves only if the entity would be out of sight. */
  reveal(id: string) {
    if (this.subject?.kind === 'all') this.adjust()
    else this.fly({ kind: 'reveal', id })
  }

  zoomBy(by: number) {
    // Pressed again on the way there: go on from where it was heading.
    const heading =
      this.subject?.kind === 'zoom' && this.flight
        ? this.flight.from.zoom * this.subject.by
        : this.graph.getZoom()
    this.fly({ kind: 'zoom', by: (heading * by) / this.graph.getZoom() })
  }

  /** Leaves the view to whoever has just moved it. */
  release = () => {
    this.subject = null
    this.flight = null
  }

  /** The area or what is shown has changed. */
  adjust() {
    if (!this.settling && this.subject)
      this.flight ??= { from: this.view(), start: performance.now() }
    this.refresh()
  }

  destroy() {
    cancelAnimationFrame(this.frame)
    this.release()
  }

  private refresh() {
    if (this.subject && !this.frame)
      this.frame = requestAnimationFrame(this.step)
  }

  private fly(subject: Subject) {
    this.subject = subject
    this.flight = { from: this.view(), start: performance.now() }
    this.refresh()
  }

  private step = (now: number) => {
    this.frame = 0
    if (this.graph.destroyed || !this.subject) return
    const duration = this.options.duration()
    const elapsed = this.flight ? now - this.flight.start : duration
    const progress = duration ? Math.min(Math.max(elapsed / duration, 0), 1) : 1
    const target = this.target(this.subject)
    if (target)
      this.apply(
        this.flight
          ? between(this.flight.from, target, ease(progress))
          : target,
      )
    if (progress >= 1) {
      // These two are done once they arrive; the others keep watching.
      if (this.subject.kind === 'zoom' || this.subject.kind === 'reveal')
        this.subject = null
      this.flight = null
    }
    if (this.flight || (this.settling && this.subject)) this.refresh()
  }

  private target(subject: Subject): View | null {
    const area = this.options.area()
    if (area.width <= 0 || area.height <= 0) return null
    if (subject.kind === 'zoom') {
      const from = this.flight?.from ?? this.view()
      return { ...from, zoom: from.zoom * subject.by }
    }
    const box = this.boxFor(subject)
    if (!box) return null
    return subject.kind === 'reveal'
      ? bringInto(box, area, this.flight?.from ?? this.view())
      : fitTo(box, area, FIT_MAX_ZOOM)
  }

  private boxFor(subject: Exclude<Subject, { kind: 'zoom' }>): Box | null {
    const nodes = this.graph.getNodeData().filter(({ id, style }) => {
      if (subject.kind === 'around') return subject.ids.has(id)
      if (subject.kind === 'reveal') return subject.id === id
      return style?.visibility !== 'hidden'
    })
    return boxOf(
      nodes.map(({ style, data }) => ({
        x: Number(style?.x),
        y: Number(style?.y),
        r: Number(data?.size) / 2 + MARGIN,
      })),
    )
  }

  private center(): [number, number] {
    const { left, top, width, height } = this.options.area()
    return [left + width / 2, top + height / 2]
  }

  private view(): View {
    const [x, y] = this.graph.getCanvasByViewport(this.center())
    return { zoom: this.graph.getZoom(), x, y }
  }

  private apply({ zoom, x, y }: View) {
    this.moving = true
    const center = this.center()
    if (Math.abs(zoom / this.graph.getZoom() - 1) > 0.0005)
      void this.graph.zoomTo(zoom, false, center)
    const [left, top] = this.graph.getViewportByCanvas([x, y])
    const offset: [number, number] = [center[0] - left, center[1] - top]
    if (Math.hypot(...offset) > 0.5) void this.graph.translateBy(offset, false)
    this.moving = false
  }
}
