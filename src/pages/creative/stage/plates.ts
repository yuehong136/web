import { Mesh, Points, type PerspectiveCamera, type WebGLRenderer } from 'three'
import { plateOrder, type Plate, type PlateName } from '@/api/creative-stage'
import type { ActorSkin } from '@/pages/creative/stage/skin'
import type { Scenery } from '@/pages/creative/stage/scenery'

// Same mesh conventions as the approved humanoid recipe. Unclassified geometry
// belongs to the figure. No character name or fixed number of meshes.
export function wardrobePlate(material: string): PlateName {
  if (material.endsWith('Plate')) return 'plate'
  if (material.endsWith('Banner')) return 'banner'
  if (material === 'Hair' || material === 'Strand') return 'hair'
  return 'figure'
}

function encode(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (png) => (png ? resolve(png) : reject(new Error('no_preview'))),
      'image/png',
    ),
  )
}

// Resolve a layer over the preceding clean plate. Coverage comes from the
// multisampled depth pass. Shadows and subpixel occlusion can require more
// opacity than geometric coverage alone. Solve the standard source-over
// equation with the smallest increase that keeps all RGB channels in gamut.
export function compositeMatte(
  under: Uint8ClampedArray,
  over: Uint8ClampedArray,
  layer: Uint8ClampedArray,
) {
  for (let i = 0; i < layer.length; i += 4) {
    let alpha = layer[i + 3]
    if (alpha === 255) {
      layer[i] = over[i]
      layer[i + 1] = over[i + 1]
      layer[i + 2] = over[i + 2]
      continue
    }
    if (
      !alpha &&
      under[i] === over[i] &&
      under[i + 1] === over[i + 1] &&
      under[i + 2] === over[i + 2]
    )
      continue
    for (let c = i; c < i + 3; c++) {
      const delta = over[c] - under[c]
      if (delta)
        alpha = Math.max(
          alpha,
          Math.ceil((255 * delta) / (delta > 0 ? 255 - under[c] : -under[c])),
        )
    }
    for (let c = i; c < i + 3; c++)
      layer[c] = under[c] + ((over[c] - under[c]) * 255) / alpha
    layer[i + 3] = alpha
  }
}

export function renderPlates(
  renderer: WebGLRenderer,
  camera: PerspectiveCamera,
  art: Scenery,
  skin: ActorSkin,
  size: readonly [number, number],
): Promise<Plate[]> {
  const scene = art.world
  const [width, height] = size
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    Math.min(width, height) < 1 ||
    Math.max(width, height) > 1280
  )
    throw new Error('invalid_media')
  const register = new Map<Mesh, PlateName>()
  for (const { mesh, fabric } of skin.layers)
    register.set(mesh, wardrobePlate(fabric.name))
  art.star.traverseVisible((o) => {
    if (o instanceof Mesh) register.set(o, 'prop')
  })
  const objects = new Map<Mesh | Points, PlateName>()
  scene.traverseVisible((o) => {
    if (o instanceof Mesh || o instanceof Points)
      objects.set(o, o instanceof Mesh ? (register.get(o) ?? 'set') : 'set')
  })
  const copy = document.createElement('canvas')
  copy.width = width
  copy.height = height
  const ctx = copy.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('no_preview')
  ctx.globalCompositeOperation = 'copy'
  const depth = renderer.autoClearDepth
  const shadows = renderer.shadowMap.autoUpdate
  const alpha = renderer.getClearAlpha()
  const included = new Set<PlateName>()
  const raw: { piece: PlateName; canvas: HTMLCanvasElement }[] = []
  try {
    // Point sprites are specified in CSS pixels. Preserve the current display
    // scale even though the frozen frame has a fixed physical resolution.
    const ratio = renderer.getPixelRatio()
    renderer.setDrawingBufferSize(width / ratio, height / ratio, ratio)
    if (
      renderer.domElement.width !== width ||
      renderer.domElement.height !== height
    )
      renderer.setDrawingBufferSize(width, height, 1)
    renderer.setClearAlpha(0)
    if (!renderer.getContext().getContextAttributes()?.alpha)
      throw new Error('no_preview')
    let previous: ImageData | undefined
    for (const piece of plateOrder) {
      if (![...objects.values()].includes(piece)) continue
      included.add(piece)
      // Populate the depth buffer with this object and everything *below* it.
      // Parts added later cannot cut holes in earlier layers. The second pass
      // clears colour only, so hair behind a shoulder stays behind it.
      for (const [node, key] of objects) node.visible = included.has(key)
      renderer.autoClearDepth = true
      renderer.shadowMap.autoUpdate = true
      renderer.render(scene, camera)
      ctx.drawImage(renderer.domElement, 0, 0)
      const full = ctx.getImageData(0, 0, width, height)
      if (piece !== 'set') {
        for (const [node, key] of objects) node.visible = key === piece
        renderer.autoClearDepth = false
        renderer.shadowMap.autoUpdate = false
        renderer.render(scene, camera)
      }
      if (renderer.getContext().isContextLost()) throw new Error('no_preview')
      if (piece !== 'set') ctx.drawImage(renderer.domElement, 0, 0)
      const visible =
        piece === 'set' ? full : ctx.getImageData(0, 0, width, height)
      const pixels = visible.data
      let i = 3
      while (i < pixels.length && !pixels[i]) i += 4
      if (i >= pixels.length) continue
      if (previous) compositeMatte(previous.data, full.data, pixels)
      previous = full
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const target = canvas.getContext('2d')
      if (!target) throw new Error('no_preview')
      target.putImageData(visible, 0, 0)
      raw.push({ piece, canvas })
    }
    if (!raw.length) throw new Error('no_preview')
  } finally {
    for (const node of objects.keys()) node.visible = true
    renderer.setClearAlpha(alpha)
    renderer.shadowMap.autoUpdate = shadows
    renderer.autoClearDepth = depth
    copy.width = 0
  }
  return Promise.all(
    raw.map(async ({ piece, canvas }) => {
      try {
        return { piece, png: await encode(canvas) }
      } finally {
        canvas.width = 0
      }
    }),
  )
}
