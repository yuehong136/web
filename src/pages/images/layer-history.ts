import isEqual from 'lodash/isEqual'
import { useState } from 'react'
import type { LayerOutput, RasterLayer, LayerText } from '@/api/image-artworks'

export interface LayerHistory {
  current: LayerOutput
  past: LayerOutput[]
  future: LayerOutput[]
  group?: string
}
export function ordered(output: LayerOutput): LayerOutput {
  return {
    ...output,
    layers: [...output.layers].sort((a, b) => a.z_index - b.z_index),
  }
}
export function begin(output: LayerOutput): LayerHistory {
  return { past: [], future: [], current: ordered(output) }
}
export const identity = { dx: 0, dy: 0, scale_x: 1, scale_y: 1, rotate_deg: 0 }
type Transform = RasterLayer['transform']
export type LayerChange =
  | { type: 'move'; id: string; transform: Partial<Transform> }
  | { type: 'step'; id: string; dx: number; dy: number }
  | { type: 'depth'; id: string; direction: 1 | -1 }
  | { type: 'place'; id: string; over: string }
  | { type: 'visibility'; id: string }
  | { type: 'opacity'; id: string; opacity: number }
  | { type: 'text'; id: string; text?: LayerText }
  | { type: 'reset'; output: LayerOutput }
export type Edit = LayerChange | { type: 'undo' | 'redo' | 'commit' }

function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, Math.round(n * 10000) / 10000))
}
export function transformOf(t: Transform): Transform {
  return {
    dx: clamp(t.dx, -32768, 32768),
    dy: clamp(t.dy, -32768, 32768),
    scale_x: clamp(t.scale_x, 0.01, 16),
    scale_y: clamp(t.scale_y, 0.01, 16),
    rotate_deg: clamp(t.rotate_deg, -180, 180),
  }
}

function changed(output: LayerOutput, action: LayerChange) {
  if (action.type === 'reset') return ordered(action.output)
  const layers = output.layers.slice()
  const i = layers.findIndex((l) => l.layer_id === action.id)
  const layer = layers[i]
  if (
    !layer ||
    (!layer.z_index && !['opacity', 'visibility'].includes(action.type))
  )
    return output
  switch (action.type) {
    case 'move':
      layers[i] = {
        ...layer,
        transform: transformOf({ ...layer.transform, ...action.transform }),
      }
      break
    case 'step':
      layers[i] = {
        ...layer,
        transform: transformOf({
          ...layer.transform,
          dx: layer.transform.dx + action.dx,
          dy: layer.transform.dy + action.dy,
        }),
      }
      break
    case 'depth':
    case 'place': {
      const j =
        action.type === 'depth'
          ? i + action.direction
          : layers.findIndex((l) => l.layer_id === action.over)
      if (!layers[j]?.z_index || i === j) return output
      // Keep the original set of depths, including gaps in provider output.
      layers.splice(i, 1)
      layers.splice(j, 0, layer)
      for (let k = Math.min(i, j); k <= Math.max(i, j); k++) {
        layers[k] = { ...layers[k], z_index: output.layers[k].z_index }
      }
      break
    }
    case 'visibility':
      layers[i] = { ...layer, visible: !layer.visible }
      break
    case 'opacity':
      layers[i] = { ...layer, opacity: clamp(action.opacity, 0, 1) }
      break
    case 'text': {
      const next = { ...layer }
      next.mode = action.text ? 'text' : 'raster'
      if (action.text) next.text = action.text
      else delete next.text
      layers[i] = next
    }
  }
  return { ...output, layers }
}

// Transient pointer motion stays in Konva. A gesture or slider sweep is a single undo step.
export function editHistory(
  state: LayerHistory,
  action: Edit,
  group?: string,
): LayerHistory {
  const { past, current, future } = state
  switch (action.type) {
    case 'commit':
      return { ...state, group: undefined }
    case 'undo':
      return past.length
        ? {
            past: past.slice(0, -1),
            current: past[past.length - 1],
            future: [current, ...future],
          }
        : state
    case 'redo':
      return future.length
        ? {
            past: [...past, current],
            current: future[0],
            future: future.slice(1),
          }
        : state
    default: {
      const next = changed(current, action)
      if (isEqual(current, next)) return state
      return {
        current: next,
        past:
          group && state.group === group ? past : [...past.slice(-79), current],
        future: [],
        group,
      }
    }
  }
}

// Frozen layers keep their content, z-index and geometry even across undo, reset and drag sorting.
export function respectsLocks(
  previous: LayerOutput,
  next: LayerOutput,
  locked: string[],
) {
  return locked.every((id) =>
    isEqual(
      previous.layers.find((layer) => layer.layer_id === id),
      next.layers.find((layer) => layer.layer_id === id),
    ),
  )
}
export function useLayerHistory(
  id: string,
  output?: LayerOutput,
  seed = output,
  locked: string[] = [],
  toggleLock?: (id: string) => void,
) {
  const init = () => ({
    id,
    history: seed ? begin(seed) : undefined,
    selected:
      seed?.layers.find((l) => l.z_index && l.visible)?.layer_id ??
      seed?.layers[0]?.layer_id,
  })
  const [state, set] = useState(init)
  if (state.id !== id || !!state.history !== !!output) set(init())
  const history = state.history
  const selected = history?.current.layers.find(
    (layer) => layer.layer_id === state.selected,
  )
  const dirty =
    !!output && !!history && !isEqual(ordered(output), history.current)
  const select = (selected: string) => set((old) => ({ ...old, selected }))
  const edit = (action: Edit, group?: string) =>
    set((old) => {
      if (!old.history) return old
      const changed = editHistory(old.history, action, group)
      return respectsLocks(old.history.current, changed.current, locked)
        ? { ...old, history: changed }
        : old
    })
  function allowed(action: Edit) {
    return (
      !!history &&
      respectsLocks(
        history.current,
        editHistory(history, action).current,
        locked,
      )
    )
  }
  return { history, selected, dirty, select, edit, locked, toggleLock, allowed }
}
export type LayerState = ReturnType<typeof useLayerHistory>
