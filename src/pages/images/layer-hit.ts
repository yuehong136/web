import type { Image as Picture } from 'konva/lib/shapes/Image'
import type { LayerOutput } from '@/api/image-artworks'

// A hit-only alpha mask avoids duplicating Konva's full-resolution scene caches.
// It uses the private preview already on screen, never the original file.
export function createLayerHitMap() {
  const masks = new Map<string, HTMLCanvasElement>()
  function update(
    node: Picture,
    image: HTMLImageElement | null,
    count: number,
  ) {
    const old = masks.get(node.id())
    if (old) {
      old.width = old.height = 0
      masks.delete(node.id())
    }
    if (!image) return
    const width = image.naturalWidth,
      height = image.naturalHeight
    const factor = Math.min(
      1,
      1536 / Math.max(width, height),
      Math.sqrt(12_000_000 / Math.max(1, count * width * height)),
    )
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.floor(width * factor))
    canvas.height = Math.max(1, Math.floor(height * factor))
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (!context) return
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height)
    // Nonzero antialiased edges count as part of the object. Using the
    // real shape key keeps Konva's native pointer capture and drag behavior.
    for (let i = 3; i < pixels.data.length; i += 4)
      if (pixels.data[i]) pixels.data[i] = 255
    context.putImageData(pixels, 0, 0)
    context.globalCompositeOperation = 'source-in'
    context.fillStyle = node.colorKey
    context.fillRect(0, 0, canvas.width, canvas.height)
    masks.set(node.id(), canvas)
  }
  function bind(node: Picture) {
    node.hitFunc((context) => {
      const mask = masks.get(node.id())
      if (!mask) return
      context.save()
      context.setAttr('imageSmoothingEnabled', false)
      context.drawImage(mask, 0, 0, node.width(), node.height())
      context.restore()
    })
  }
  function hits(
    output: LayerOutput,
    nodes: Map<string, Picture>,
    point: { x: number; y: number },
  ) {
    const result: string[] = []
    for (const item of output.layers) {
      // Background remains selectable on empty pixels and in the layer list.
      if (!item.z_index) continue
      const node = nodes.get(item.layer_id)
      const mask = masks.get(item.layer_id)
      if (
        !node ||
        !node.isListening() ||
        !node.isVisible() ||
        !node.opacity() ||
        !mask
      )
        continue
      const local = node.getAbsoluteTransform().copy().invert().point(point)
      if (
        local.x < 0 ||
        local.y < 0 ||
        local.x >= node.width() ||
        local.y >= node.height()
      )
        continue
      const pixel = mask
        .getContext('2d')
        ?.getImageData(
          Math.floor((local.x * mask.width) / node.width()),
          Math.floor((local.y * mask.height) / node.height()),
          1,
          1,
        )
      if (pixel?.data[3]) result.push(item.layer_id)
    }
    return result.reverse()
  }
  return {
    bind,
    update,
    hits,
    clear: () => {
      masks.forEach((canvas) => {
        canvas.width = canvas.height = 0
      })
      masks.clear()
    },
  }
}
