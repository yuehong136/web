import { Operator } from '../../constant'
import useGraphStore from '../../store'

/** Recheck the current node before acting on an open menu or toolbar. */
export function removeCanvasNode(id: string) {
  const state = useGraphStore.getState()
  const node = state.getNode(id)
  if (!node || node.deletable === false || node.data.label === Operator.Begin)
    return
  if (
    node.data.label === Operator.Iteration ||
    node.data.label === Operator.Loop
  )
    state.deleteIterationNodeById(id)
  else state.deleteNodeById(id)
}

export function duplicateCanvasNode(id: string) {
  const state = useGraphStore.getState()
  const node = state.getNode(id)
  if (node && node.data.label !== Operator.Begin)
    state.duplicateNode(id, node.data.label)
}
