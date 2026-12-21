import type { Cut, Layer } from '@/api/creative-document'
import { centre, placeImage, type Size } from './board-geometry'
import { rig, piece } from './character'
import type { DeskState } from './desk'
import { patchLayer } from './edit-policy'
import { check, type Library } from './timeline'

export function pointOn(layer: Layer, size: Size, socket: [number, number]) {
  const { x, y, offsetX, offsetY, rotation } = placeImage(layer, size)
  const rad = (rotation * Math.PI) / 180,
    c = Math.cos(rad),
    s = Math.sin(rad)
  const a = (layer.width * size[0] * socket[0]) / 1e6 - offsetX
  const b = (layer.height * size[1] * socket[1]) / 1e6 - offsetY
  return { x: x + c * a - s * b, y: y + s * a + c * b }
}

export function dependents(
  doc: Cut,
  library: Library,
  id: string,
  patch: Partial<Layer>,
  size: Size,
) {
  const parent = doc.board.layers.find((l) => l.id === id)
  const asset = parent?.asset_id ? library.get(parent.asset_id) : undefined
  const code = piece(asset)
  if (
    !parent ||
    !code ||
    !['hand', 'profile', 'gaze', 'astrolabe'].includes(code)
  )
    return []
  const skeleton = rig(doc.board, library)
  if (!skeleton) return []
  const targets =
    code === 'hand'
      ? ['halo', 'astrolabe']
      : code === 'astrolabe'
        ? ['halo']
        : ['hair']
  const socket = asset?.origin.socket ?? [centre.x, centre.y]
  const a = pointOn(parent, size, socket)
  const b = pointOn({ ...parent, ...patch }, size, socket)
  const dx = Math.round(((b.x - a.x) * 1000) / size[0]),
    dy = Math.round(((b.y - a.y) * 1000) / size[1])
  if (!dx && !dy) return []
  return targets.map((key) => {
    const layer = skeleton.bones.get(key)!
    return {
      id: layer.id,
      x: layer.x + dx,
      y: layer.y + dy,
      locked: layer.locked,
    }
  })
}

export function poseChange(
  state: DeskState,
  library: Library,
  size: Size,
  id: string,
  patch: Partial<Layer>,
  group?: string,
) {
  // Measure a whole gesture from its starting document. Repeatedly rounding
  // single-degree moves would otherwise drift many pixels from the hand.
  const base =
    group && state.group === group ? state.past.at(-1)?.document : undefined
  const source = base ?? state.doc
  return state.edit((doc) => {
    const linked = state.linkParts
      ? dependents(source, library, id, patch, size)
      : []
    let document = patchLayer(base ?? doc, id, patch)
    for (const target of linked) {
      check(!target.locked, 'placement_locked')
      const { x, y } = target
      check(Math.abs(x) <= 1000 && Math.abs(y) <= 1000, 'lan_bounds')
      document = patchLayer(document, target.id, { x, y })
    }
    return { document, focus: id }
  }, group)
}
