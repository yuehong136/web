import { useOptionsStore, type ReactFlowState } from '@xyflow/react'

const isLocked = (state: ReactFlowState) =>
  !state.nodesDraggable && !state.nodesConnectable && !state.elementsSelectable

/** Whether the lock in the canvas controls is on: look, but do not touch. */
export const useCanvasLocked = () => useOptionsStore(isLocked)
