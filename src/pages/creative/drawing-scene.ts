import Konva from 'konva/lib/Core'
import { Circle } from 'konva/lib/shapes/Circle'
import { Rect } from 'konva/lib/shapes/Rect'
import { Line } from 'konva/lib/shapes/Line'
import { Text } from 'konva/lib/shapes/Text'
import { Image as Picture } from 'konva/lib/shapes/Image'
import { Transformer } from 'konva/lib/shapes/Transformer'
import type { Cut, Layer, StudioCapabilities } from '@/api/creative-document'
import { imageHit, placeImage, resizeImage } from './board-geometry'
import { newLayer } from './edit-policy'
import { clamp } from './timeline'

type Stroke = Layer['points']
export type Instrument = {
  tool: 'select' | 'ink' | 'hand'
  color: string
  size: number
}
interface CanvasState {
  board: Cut['board']
  active: string
  locked: boolean
  brush: Instrument
  zoom: number
  caption?: { layer: Layer; input: HTMLTextAreaElement }
}
interface Options {
  change: (id: string, patch: Partial<Layer>) => boolean
  linked: (
    id: string,
    patch: Partial<Layer>,
  ) => { id: string; x: number; y: number; locked: boolean }[]
  select: (id: string) => void
  stroke: (layer: Layer) => void
  activate: (layer: Layer) => void
  caps: StudioCapabilities
}
export function strokeLayer(
  points: Stroke,
  brush: Instrument,
  size: [number, number],
) {
  const bounds = (axis: 0 | 1) => {
    const ns = points.map((p) => p[axis])
    const pad = Math.ceil((brush.size * 600) / size[axis]) + 1
    const start = Math.max(0, Math.min(...ns) - pad)
    const end = Math.min(1000, Math.max(...ns) + pad)
    return { start, span: Math.max(1, end - start) }
  }
  const x = bounds(0),
    y = bounds(1)
  return newLayer('ink', {
    color: brush.color,
    size: brush.size,
    x: x.start,
    y: y.start,
    width: x.span,
    height: y.span,
    points: points.map(([a, b]) => [
      Math.round(((a - x.start) * 1000) / x.span),
      Math.round(((b - y.start) * 1000) / y.span),
    ]),
  })
}

// Crop the source rather than clipping a much larger child. A Transformer measures
// children before the group clip, so oversized children would move the handles off the artboard.
export function frameImage(
  fit: Layer['fit'],
  sw: number,
  sh: number,
  width: number,
  height: number,
) {
  if (fit === 'cover') {
    const scale = Math.max(width / sw, height / sh)
    const w = Math.min(sw, width / scale),
      h = Math.min(sh, height / scale)
    return {
      width,
      height,
      x: 0,
      y: 0,
      crop: { x: (sw - w) / 2, y: (sh - h) / 2, width: w, height: h },
    }
  }
  const scale = Math.min(width / sw, height / sh)
  const w = sw * scale,
    h = sh * scale
  return { width: w, height: h, x: (width - w) / 2, y: (height - h) / 2 }
}

export function createDrawing(
  host: HTMLDivElement,
  options: Options | Pick<Options, 'caps'>,
) {
  const controls = 'select' in options ? options : undefined
  const stage = new Konva.Stage({ container: host, listening: !!controls })
  const surface = new Konva.Layer({ listening: !!controls })
  const canvas = new Konva.Group()
  const overlay = new Konva.Layer()
  const resize = new Transformer({
    rotateEnabled: false,
    flipEnabled: false,
    ignoreStroke: true,
    anchorSize: 8,
    anchorCornerRadius: 2,
    borderStrokeWidth: 1.5,
    boundBoxFunc: (prev, next) =>
      next.width >= 5 && next.height >= 5 ? next : prev,
  })
  const images = new Map<string, HTMLImageElement>()
  const nodes = new Map<string, Konva.Group>()
  stage.add(surface, overlay)
  surface.add(canvas)
  const pin = new Circle({
    radius: 5,
    strokeWidth: 2,
    listening: false,
    visible: false,
  })
  overlay.add(resize, pin)
  let state: CanvasState | undefined
  let scale = 1
  let line: Line | undefined
  let stroke: Stroke = []
  let pan = { x: 0, y: 0 }
  function updatePin() {
    const node = resize.nodes()[0]
    const show =
      !!node && !!state?.board.layers.find((l) => l.id === state?.active)?.pivot
    pin.visible(show)
    if (show) pin.position(node.getAbsolutePosition())
  }
  function selection(s: CanvasState) {
    const node = nodes.get(s.active)
    resize.nodes(
      !s.locked && s.brush.tool === 'select' && node?.draggable() ? [node] : [],
    )
    updatePin()
    overlay.batchDraw()
  }
  function layout() {
    if (!state) return
    const [width, height] = options.caps.formats[state.board.format]
    const w = host.clientWidth,
      h = host.clientHeight
    if (!w || !h) return
    stage.size({ width: w, height: h })
    // The editor leaves room for handles. Review must fill the frame exactly.
    const pad = controls ? 34 : 0
    scale =
      Math.max(0.015, Math.min((w - pad) / width, (h - pad) / height)) *
      state.zoom
    canvas.scale({ x: scale, y: scale })
    canvas.position({
      x: (w - width * scale) / 2 + pan.x,
      y: (h - height * scale) / 2 + pan.y,
    })
    canvas.clip({ x: 0, y: 0, width, height })
    // Keep native selection, IME and keyboard input aligned with the transformed artboard.
    if (state.caption) {
      const { layer, input } = state.caption
      const family =
        options.caps.fonts.find((f) => f.key === layer.font)?.family ??
        'sans-serif'
      const fontSize = Math.max(14, layer.size * scale)
      const boxWidth = Math.min(
        w - 10,
        Math.max(96, (width * scale * layer.width) / 1000),
      )
      const boxHeight = Math.min(
        h - 10,
        Math.max(fontSize * 1.2, (height * scale * layer.height) / 1000),
      )
      Object.assign(input.style, {
        left:
          clamp(
            canvas.x() + (width * scale * layer.x) / 1000,
            4,
            w - boxWidth - 4,
          ) + 'px',
        top:
          clamp(
            canvas.y() + (height * scale * layer.y) / 1000 - fontSize * 0.15,
            4,
            h - boxHeight - 4,
          ) + 'px',
        width: boxWidth + 'px',
        height: boxHeight + 'px',
        fontFamily: family,
        fontSize: fontSize + 'px',
        lineHeight: '1.2',
        color: layer.color,
        caretColor: layer.color,
      })
    }
    canvas.draggable(state.brush.tool === 'hand')
    host.style.cursor =
      state.brush.tool === 'ink'
        ? 'crosshair'
        : state.brush.tool === 'hand'
          ? 'grab'
          : 'default'
    resize.forceUpdate()
    updatePin()
    stage.batchDraw()
  }

  function draw(s: CanvasState) {
    const [width, height] = options.caps.formats[s.board.format]
    canvas.destroyChildren()
    nodes.clear()
    canvas.add(new Rect({ width, height, fill: s.board.color }))
    for (const l of s.board.layers) {
      if (!l.visible || l.id === s.caption?.layer.id) continue
      const w = (l.width * width) / 1000,
        h = (l.height * height) / 1000
      const movable = !s.locked && !l.locked && s.brush.tool === 'select'
      const place = placeImage(l, [width, height])
      const group = new Konva.Group({
        ...place,
        width: w,
        height: h,
        draggable: movable,
        opacity: l.opacity / 100,
        clipX: 0,
        clipY: 0,
        clipWidth: w,
        clipHeight: h,
        listening: !s.locked && s.brush.tool === 'select' && !l.locked,
      })
      // A bounded hit target also keeps whitespace in the editable text frame selectable.
      const hit = new Rect({
        width: w,
        height: h,
        fill: l.kind === 'rect' ? l.color : 'transparent',
        listening: l.kind !== 'image' || l.opacity > 0,
      })
      group.add(hit)
      if (l.kind === 'text') {
        const family =
          options.caps.fonts.find((f) => f.key === l.font)?.family ??
          'sans-serif'
        group.add(
          new Text({
            text: l.text,
            fontSize: l.size,
            fontFamily: family,
            wrap: 'none',
            lineHeight: 1.2,
            y: -l.size * 0.15,
            width: w,
            height: h + l.size * 0.2,
            fill: l.color,
            listening: false,
          }),
        )
      } else if (l.kind === 'image' && l.asset_id) {
        const image = images.get(l.asset_id)
        if (image) {
          const frame = frameImage(
            l.fit,
            image.naturalWidth,
            image.naturalHeight,
            w,
            h,
          )
          if (movable) {
            const mask = imageHit(image, frame)
            if (mask) hit.hitFunc(mask)
          }
          group.add(new Picture({ image, ...frame, listening: false }))
        }
      } else if (l.kind === 'ink') {
        group.add(
          new Line({
            points: l.points.flatMap(([x, y]) => [
              (x * w) / 1000,
              (y * h) / 1000,
            ]),
            stroke: l.color,
            strokeWidth: l.size,
            lineJoin: 'round',
            listening: false,
          }),
        )
      }
      canvas.add(group)
      if (!controls) continue
      nodes.set(l.id, group)
      group.on('pointerdown', () => controls.select(l.id))
      group.on('dblclick dbltap', () => controls.activate(l))
      const geometry = () =>
        resizeImage(
          l,
          [width, height],
          group.x(),
          group.y(),
          group.scaleX(),
          group.scaleY(),
        )
      let companions = new Set<string>()
      const preview = () => {
        updatePin()
        const linked = controls.linked(l.id, geometry())
        const next = new Set<string>()
        for (const { id, x, y, locked } of linked) {
          const child = nodes.get(id)
          if (child && !locked) {
            child.position({
              x: (x * width) / 1000 + child.offsetX(),
              y: (y * height) / 1000 + child.offsetY(),
            })
            next.add(id)
          }
        }
        // Returning to the initial point may remove all deltas.
        for (const id of companions)
          if (!next.has(id)) {
            const before = s.board.layers.find((item) => item.id === id)
            if (before)
              nodes.get(id)?.position(placeImage(before, [width, height]))
          }
        companions = next
      }
      group.on('transform', preview)
      group.on('dragmove', () => {
        if (place.rotation) {
          preview()
          return
        }
        const x = group.x() - place.offsetX,
          y = group.y() - place.offsetY
        const snap = (n: number, total: number, len: number) =>
          [0, (total - len) / 2, total - len].find(
            (v) => Math.abs(n - v) * scale <= 4,
          ) ?? n
        group.position({
          x: snap(x, width, w) + place.offsetX,
          y: snap(y, height, h) + place.offsetY,
        })
        preview()
      })
      group.on('dragend transformend', () => {
        if (!controls.change(l.id, geometry()) && state) draw(state)
      })
    }
    selection(s)
    layout()
  }
  function point(): [number, number] | undefined {
    const p = canvas.getRelativePointerPosition()
    if (!p || !state) return
    const [w, h] = options.caps.formats[state.board.format]
    return [
      clamp(Math.round((p.x * 1000) / w), 0, 1000),
      clamp(Math.round((p.y * 1000) / h), 0, 1000),
    ]
  }
  stage.on('pointerdown', (e) => {
    if (!controls || !state || state.locked || e.evt.button !== 0) return
    if (state.brush.tool === 'select') {
      if (e.target === stage || e.target.getParent() === canvas)
        controls.select('')
      return
    }
    if (state.brush.tool !== 'ink') return
    const p = point()
    if (!p) return
    stroke = [p]
    line = new Line({
      points: [],
      stroke: state.brush.color,
      strokeWidth: state.brush.size,
      lineJoin: 'round',
      listening: false,
    })
    canvas.add(line)
  })
  stage.on('pointermove', () => {
    if (!line || !state || stroke.length >= 800) return
    const p = point()
    if (!p) return
    const last = stroke[stroke.length - 1]
    if (Math.hypot(last[0] - p[0], last[1] - p[1]) < 1.25) return
    stroke.push(p)
    const [w, h] = options.caps.formats[state.board.format]
    line.points(stroke.flatMap(([x, y]) => [(x * w) / 1000, (y * h) / 1000]))
    surface.batchDraw()
  })
  function finish() {
    if (!line || !state) return
    line.destroy()
    line = undefined
    if (stroke.length > 1)
      controls?.stroke(
        strokeLayer(
          stroke,
          state.brush,
          options.caps.formats[state.board.format],
        ),
      )
    stroke = []
  }
  stage.on('pointerup pointercancel pointerleave', finish)
  canvas.on('dragend', () => {
    if (!state || state.brush.tool !== 'hand') return
    const [w, h] = options.caps.formats[state.board.format]
    pan = {
      x: canvas.x() - (stage.width() - w * scale) / 2,
      y: canvas.y() - (stage.height() - h * scale) / 2,
    }
  })
  const observer = new ResizeObserver(layout)
  observer.observe(host)
  return {
    update(s: CanvasState) {
      const prev = state
      state = s
      if (
        (s.zoom === 1 && prev?.zoom !== 1) ||
        prev?.board.format !== s.board.format
      )
        pan = { x: 0, y: 0 }
      const color = getComputedStyle(host).getPropertyValue(
        '--color-accent-solid',
      )
      pin.fill(color)
      pin.stroke(getComputedStyle(host).getPropertyValue('--color-surface'))
      resize.borderStroke(color)
      resize.anchorStroke(color)
      if (
        prev?.board !== s.board ||
        prev?.caption?.layer !== s.caption?.layer ||
        prev?.brush.tool !== s.brush.tool ||
        prev?.locked !== s.locked
      )
        draw(s)
      else {
        selection(s)
        layout()
      }
    },
    image(id: string, img?: HTMLImageElement) {
      if (img) images.set(id, img)
      else images.delete(id)
      if (state) draw(state)
    },
    reset() {
      pan = { x: 0, y: 0 }
      layout()
    },
    destroy() {
      observer.disconnect()
      images.clear()
      stage.destroy()
    },
  }
}
export type Drawing = ReturnType<typeof createDrawing>
