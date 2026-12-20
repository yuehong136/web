import type { GeneratedImage } from '@/api/image-generations'

// This is a temporary, client-only preview. Keep the original files and
// document order intact, even when a placement set cannot be recomposed.
export function layerLayout(images: GeneratedImage[]) {
  const base = images.find((image) => image.layer?.z_index === 0)
  if (images.length < 2 || !base?.width || !base.height) return
  const { width, height } = base
  const layers = []
  const depths = new Set<number>()
  const ids = new Set<string>()
  let pixels = 0
  let bytes = 0
  for (const image of images) {
    if (!image.layer || !image.width || !image.height) return
    const { z_index: z, bounds } = image.layer
    const [left, top, right, bottom] = bounds
    if (
      depths.has(z) ||
      ids.has(image.id) ||
      right > width ||
      bottom > height ||
      (z === 0 && (left || top || right !== width || bottom !== height))
    )
      return
    depths.add(z)
    ids.add(image.id)
    pixels += image.width * image.height
    bytes += image.size
    layers.push({
      id: image.id,
      z,
      left,
      top,
      width: right - left,
      height: bottom - top,
      sourceWidth: image.width,
      sourceHeight: image.height,
    })
  }
  // A split may contain 100 originals. Only opt in to simultaneous decoding
  // for small sets. All individual files stay available in the filmstrip.
  return {
    width,
    height,
    layers: layers.sort((a, b) => a.z - b.z),
    previewable:
      layers.length <= 12 && pixels <= 32_000_000 && bytes <= 32 * 1024 * 1024,
  }
}

export type LayerLayout = NonNullable<ReturnType<typeof layerLayout>>
