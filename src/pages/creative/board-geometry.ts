import type { ShapeConfig } from 'konva/lib/Shape'
import type { Layer } from '@/api/creative-document'
import { clamp } from './timeline'

export type Size = [number, number]

export const centre = { x: 500, y: 500, angle: 0 }

export function placeImage(l: Layer, [width, height]: Size) {
  const p = l.pivot
  const offsetX = p ? (p.x * l.width * width) / 1e6 : 0
  const offsetY = p ? (p.y * l.height * height) / 1e6 : 0
  return {
    x: (l.x * width) / 1000 + offsetX,
    y: (l.y * height) / 1000 + offsetY,
    offsetX,
    offsetY,
    rotation: p?.angle ?? 0,
  }
}

export function resizeImage(
  l: Layer,
  size: Size,
  x: number,
  y: number,
  sx: number,
  sy: number,
) {
  const p = placeImage(l, size)
  return {
    x: clamp(Math.round(((x - p.offsetX * sx) * 1000) / size[0]), -1000, 1000),
    y: clamp(Math.round(((y - p.offsetY * sy) * 1000) / size[1]), -1000, 1000),
    width: clamp(Math.round(l.width * sx), 1, 2000),
    height: clamp(Math.round(l.height * sy), 1, 2000),
  }
}

// A transparent accessory must never block the face behind it. Sample each
// decoded blob once. Keep just horizontal runs for the hit canvas, never a
// second full-size scene cache. Rendering always uses the full proxy.
type Row = [number, number, number]
type Mask = { w: number; h: number; rows: Row[] }
const masks = new WeakMap<HTMLImageElement, Mask>()
export function opaqueRows(
  bytes: Uint8ClampedArray,
  w: number,
  h: number,
): Row[] {
  const rows: Row[] = []
  for (let y = 0; y < h; y++) {
    let start = -1
    for (let x = 0; x <= w; x++) {
      const solid = x < w && bytes[(y * w + x) * 4 + 3] >= 32
      if (solid && start < 0) start = x
      if (!solid && start >= 0) {
        rows.push([start, y, x - start])
        start = -1
      }
    }
  }
  return rows
}

function sample(image: HTMLImageElement) {
  const previous = masks.get(image)
  if (previous) return previous
  const scale = Math.min(
    1,
    192 / Math.max(image.naturalWidth, image.naturalHeight),
  )
  const canvas = document.createElement('canvas')
  const w = (canvas.width = Math.max(1, Math.round(image.naturalWidth * scale)))
  const h = (canvas.height = Math.max(
    1,
    Math.round(image.naturalHeight * scale),
  ))
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.drawImage(image, 0, 0, w, h)
  const rows = opaqueRows(ctx.getImageData(0, 0, w, h).data, w, h)
  const mask = { w, h, rows }
  masks.set(image, mask)
  return mask
}

type Rect = { x: number; y: number; width: number; height: number }

export function imageHit(
  image: HTMLImageElement,
  frame: Rect & { crop?: Rect },
): ShapeConfig['hitFunc'] {
  const mask = sample(image)
  if (!mask) return
  const crop = frame.crop ?? {
    x: 0,
    y: 0,
    width: image.naturalWidth,
    height: image.naturalHeight,
  }
  const x = frame.x - (crop.x * frame.width) / crop.width
  const y = frame.y - (crop.y * frame.height) / crop.height
  const dx = (image.naturalWidth * frame.width) / (crop.width * mask.w)
  const dy = (image.naturalHeight * frame.height) / (crop.height * mask.h)
  return (ctx, shape) => {
    ctx.beginPath()
    for (const [a, b, len] of mask.rows)
      ctx.rect(x + a * dx, y + b * dy, len * dx, dy)
    ctx.fillStrokeShape(shape)
  }
}
