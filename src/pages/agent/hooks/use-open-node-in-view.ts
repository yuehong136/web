import type { Edge, ReactFlowInstance } from '@xyflow/react'
import { useEffect, useRef } from 'react'
import { isInView, reveal } from '../canvas/viewport'
import type { EditorColumnsState } from '../components/editor-columns/use-editor-columns'
import useGraphStore from '../store'
import type { RAGFlowNodeType } from '../types'

/** From the edge of the canvas; the node was already in sight when clicked. */
const MARGIN = 24

/** Keeps the node whose form is open in sight when that form, or the run
 * panel, takes some of the canvas. A node that was panned away stays away. */
export function useOpenNodeInView(
  flow: ReactFlowInstance<RAGFlowNodeType, Edge> | undefined,
  { canvasSize, formShown: open, stacked }: EditorColumnsState,
) {
  const nodeId = useGraphStore((state) => state.clickedNodeId)
  const shown = useRef<{
    nodeId: string
    size: { width: number; height: number }
  } | null>(null)

  useEffect(() => {
    if (!flow || !open || stacked || !nodeId) {
      shown.current = null
      return
    }
    const size = canvasSize()
    const before = shown.current
    shown.current = { nodeId, size }
    if (before?.nodeId === nodeId && !isInView(flow, nodeId, before.size))
      return
    reveal(flow, nodeId, size, MARGIN)
  }, [flow, open, stacked, nodeId, canvasSize])
}
