import Konva from 'konva/lib/Core'
import { Image as Picture } from 'konva/lib/shapes/Image'
import { Transformer } from 'konva/lib/shapes/Transformer'
import type { LayerOutput, RasterLayer } from '@/api/image-artworks'
import { createLayerHitMap } from '@/pages/images/layer-hit'
import { transformOf, type LayerState } from '@/pages/images/layer-history'

type SceneOptions = Pick<LayerState, 'edit' | 'select'> & {
  output: LayerOutput
  selected?: string
  pan: boolean
  locked: boolean
  frozen?: string[]
  overlap?: (available: boolean) => void
}
export interface LayerScene {
  cycle: () => void
  fit: () => void
  zoom: (action: 'in' | 'out' | 'actual') => void
  update: (options: SceneOptions) => void
  asset: (id: string, image: HTMLImageElement | null) => void
  destroy: () => void
}

function geometry(item: RasterLayer) {
  const [x, y, r, b] = item.bounds
  return { width: r - x, height: b - y, cx: (r + x) / 2, cy: (b + y) / 2 }
}

function apply(node: Picture, item: RasterLayer) {
  const { cx, cy, width, height } = geometry(item)
  const { transform: t } = item
  node.setAttrs({
    image: node.image(),
    width,
    height,
    x: cx + t.dx,
    y: cy + t.dy,
    offsetX: width / 2,
    offsetY: height / 2,
    scaleX: t.scale_x,
    scaleY: t.scale_y,
    rotation: t.rotate_deg,
    opacity: item.opacity,
    visible: item.visible,
  })
}

// Konva owns continuous scene motion. Only document-space values cross the React boundary.
export function createLayerScene(
  container: HTMLDivElement,
  paper: HTMLDivElement,
  report: (scale: number, min: number, max: number) => void,
): LayerScene {
  const stage = new Konva.Stage({ container, width: 1, height: 1 })
  const layer = new Konva.Layer()
  const plane = new Konva.Group()
  const handles = new Transformer({
    flipEnabled: false,
    keepRatio: true,
    centeredScaling: true,
    enabledAnchors: [
      'top-left',
      'top-right',
      'bottom-left',
      'bottom-right',
      'middle-left',
      'middle-right',
      'top-center',
      'bottom-center',
    ],
    rotationSnaps: [0, 45, 90, 135, 180, 225, 270, 315],
    rotationSnapTolerance: 3,
    rotateAnchorOffset: 25,
    anchorSize: 10,
    anchorCornerRadius: 3,
    anchorStrokeWidth: 1.5,
    borderStrokeWidth: 1.5,
    boundBoxFunc: (old, next) =>
      Math.min(next.width, next.height) < 3 ? old : next,
  })
  stage.add(layer)
  layer.add(plane, handles)
  const nodes = new Map<string, Picture>()
  const hitMap = createLayerHitMap()
  let point: { x: number; y: number } | undefined
  let options: SceneOptions
  const targets = () =>
    point && !options.locked && !options.pan
      ? hitMap.hits(options.output, nodes, point)
      : []
  const cycle = () => {
    const hits = targets()
    if (hits.length > 1)
      options.select(
        hits[(hits.indexOf(options.selected ?? '') + 1) % hits.length],
      )
  }
  // Konva does not emit keyboard events. Keep the focus target and listeners
  // local to the stage so shortcuts never consume typing in another dialog.
  const focus = () => container.focus({ preventScroll: true })
  const step = (event: KeyboardEvent) => {
    if (
      !options ||
      options.locked ||
      options.pan ||
      event.isComposing ||
      event.altKey ||
      event.metaKey ||
      event.ctrlKey
    )
      return
    const item = options.output.layers.find(
      (layer) => layer.layer_id === options.selected,
    )
    if (
      !item?.z_index ||
      !item.visible ||
      options.frozen?.includes(item.layer_id)
    )
      return
    const amount = event.shiftKey ? 10 : 1
    const dx =
      event.key === 'ArrowLeft'
        ? -amount
        : event.key === 'ArrowRight'
          ? amount
          : 0
    const dy =
      event.key === 'ArrowUp' ? -amount : event.key === 'ArrowDown' ? amount : 0
    if (dx || dy) {
      event.preventDefault()
      options.edit({ type: 'step', id: item.layer_id, dx, dy })
    }
  }
  container.tabIndex = 0
  container.addEventListener('pointerdown', focus)
  container.addEventListener('keydown', step)
  const position = () => {
    paper.style.left = plane.x() + stage.x() + 'px'
    paper.style.top = plane.y() + stage.y() + 'px'
  }
  let customScale: number | undefined
  let min = 0.1
  let max = 4
  const layout = () => {
    if (!options) return
    const viewWidth = container.clientWidth,
      viewHeight = container.clientHeight
    if (!viewWidth || !viewHeight) return
    stage.size({ width: viewWidth, height: viewHeight })
    const { width, height } = options.output.canvas
    const margin = Math.min(48, viewWidth * 0.1, viewHeight * 0.12)
    const fit = Math.min(
      (viewWidth - margin * 2) / width,
      (viewHeight - margin * 2) / height,
    )
    min = Math.min(fit / 2, 0.1)
    max = Math.max(fit * 2, 4)
    const scale = Math.min(max, Math.max(min, customScale ?? fit))
    plane.setAttrs({
      x: (viewWidth - width * scale) / 2,
      y: (viewHeight - height * scale) / 2,
      scaleX: scale,
      scaleY: scale,
      clipWidth: width,
      clipHeight: height,
      clipX: 0,
      clipY: 0,
    })
    paper.style.width = width * scale + 'px'
    paper.style.height = height * scale + 'px'
    position()
    report(scale, min, max)
    handles.forceUpdate()
    layer.batchDraw()
  }
  const resetView = () => {
    customScale = undefined
    stage.position({ x: 0, y: 0 })
    layout()
  }
  const zoomTo = (target: number, pointer?: { x: number; y: number }) => {
    if (!options || handles.isTransforming() || stage.isDragging()) return
    customScale = Math.min(max, Math.max(min, target))
    // Keep the document pixel under the pointer stationary in the viewport.
    // Use the center as the anchor for toolbar zooms after panning.
    const ratio = customScale / plane.scaleX()
    const x = pointer ? pointer.x - stage.width() / 2 : 0
    const y = pointer ? pointer.y - stage.height() / 2 : 0
    stage.position({
      x: x - (x - stage.x()) * ratio,
      y: y - (y - stage.y()) * ratio,
    })
    layout()
  }
  stage.on('wheel', ({ evt }) => {
    const point = stage.getPointerPosition()
    if (!point || !evt.deltaY) return
    evt.preventDefault()
    const distance = evt.deltaY * (evt.deltaMode ? 16 : 1)
    const rate = evt.ctrlKey ? 0.012 : 0.002
    const zoom = Math.exp(-Math.min(0.4, Math.max(-0.4, distance * rate)))
    zoomTo(plane.scaleX() * zoom, point)
  })
  stage.on('dragmove', position)
  const resize = new ResizeObserver(layout)
  resize.observe(container)
  const theme = () => {
    const style = getComputedStyle(container)
    const color = style.getPropertyValue('--color-accent-solid').trim()
    handles.setAttrs({
      anchorFill: style.getPropertyValue('--color-overlay').trim(),
      anchorStroke: color,
      borderStroke: color,
    })
  }
  theme()
  const observer = new MutationObserver(theme)
  observer.observe(
    container.closest('[data-theme]') ?? document.documentElement,
    { attributes: true, attributeFilter: ['data-theme'] },
  )
  const finish = (node: Picture, id: string) => {
    options.overlap?.(false)
    const item = options.output.layers.find((item) => item.layer_id === id)
    if (!item || options.locked || options.frozen?.includes(id)) return
    const { cx, cy } = geometry(item)
    const transform = transformOf({
      dx: node.x() - cx,
      dy: node.y() - cy,
      scale_x: node.scaleX(),
      scale_y: node.scaleY(),
      rotate_deg: (((node.rotation() % 360) + 540) % 360) - 180,
    })
    apply(node, { ...item, transform })
    options.edit({ type: 'move', id, transform })
  }
  const create = (id: string) => {
    const node = new Picture({
      image: undefined,
      id,
      perfectDrawEnabled: false,
    })
    hitMap.bind(node)
    plane.add(node)
    nodes.set(id, node)
    node.on('mousedown touchstart', ({ evt }) => {
      if (options.pan || options.locked) return
      point = stage.getPointerPosition() ?? undefined
      const overlap = targets().length > 1
      options.overlap?.(overlap)
      if (evt.altKey && overlap) {
        node.stopDrag()
        cycle()
      } else options.select(id)
    })
    node.on('dragend transformend', () => finish(node, id))
    return node
  }
  return {
    cycle,
    fit: resetView,
    zoom: (action) =>
      zoomTo(
        action === 'actual'
          ? 1
          : plane.scaleX() * (action === 'in' ? 1.25 : 0.8),
      ),
    update(next) {
      const relayout = !options || options.output.canvas !== next.output.canvas
      const interactionChanged =
        !!options &&
        (options.output.layers !== next.output.layers ||
          options.frozen !== next.frozen ||
          options.pan !== next.pan ||
          options.locked !== next.locked)
      options = next
      stage.draggable(next.pan)
      plane.listening(!next.pan && !next.locked)
      for (const [index, item] of next.output.layers.entries()) {
        const node = nodes.get(item.layer_id) ?? create(item.layer_id)
        if (!node.isDragging() && !handles.isTransforming()) apply(node, item)
        if (node.zIndex() !== index) node.zIndex(index)
        const hit =
          item.visible &&
          item.opacity > 0 &&
          !next.frozen?.includes(item.layer_id)
        node.listening(hit)
        node.draggable(hit && !!item.z_index && !next.pan && !next.locked)
      }
      const active = next.selected ? nodes.get(next.selected) : null
      const show =
        active && active.visible() && active.draggable() && active.image()
      if (!show && handles.nodes().length) handles.nodes([])
      if (show && active && handles.nodes()[0] !== active)
        handles.nodes([active])
      if (relayout) resetView()
      if (interactionChanged) {
        // A tap after hiding, reordering or locking an object must already
        // hit the new stack. Drag gestures only update history at dragend.
        layer.drawHit()
        if (point) next.overlap?.(targets().length > 1)
      }
      layer.batchDraw()
    },
    asset(id, image) {
      const node = nodes.get(id) ?? create(id)
      node.image(image ?? undefined)
      hitMap.update(node, image, options?.output.layers.length ?? 100)
      if (
        image &&
        options &&
        options.selected === id &&
        node.visible() &&
        node.draggable()
      )
        handles.nodes([node])
      layer.batchDraw()
    },
    destroy() {
      container.removeEventListener('pointerdown', focus)
      container.removeEventListener('keydown', step)
      container.removeAttribute('tabindex')
      observer.disconnect()
      resize.disconnect()
      handles.nodes([])
      hitMap.clear()
      stage.destroy()
      nodes.clear()
    },
  }
}
