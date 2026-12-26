import { createContext } from 'react'
import type { Position, XYPosition } from '@xyflow/react'

// Agent实例上下文（用于添加节点和管理表单）
export type AgentInstanceContextType = {
  addCanvasNode: (
    type: string,
    params?: {
      nodeId?: string
      position: Position
      id?: string
      /** Exactly where, counted from the container's corner when in one.
       * Without it the pointer or the source node decides. */
      place?: { position: XYPosition; parentId?: string }
    },
  ) => (event?: { clientX: number; clientY: number }) => string | undefined
  showFormDrawer?: (e: React.MouseEvent<Element>, nodeId: string) => void
  lastNode?: string
  currentSendLoading?: boolean
  startButNotFinishedNodeIds?: string[]
  successNodeIds?: string[]
  errorNodeIds?: string[]
  nodeElapsedMap?: Record<string, number>
}

export type NodeRuntimeStatus = 'idle' | 'running' | 'success' | 'error'

/** How a node fared in the run that is under way, or in the last one. */
export function nodeRunStatus(
  {
    currentSendLoading,
    startButNotFinishedNodeIds,
    successNodeIds,
    errorNodeIds,
  }: AgentInstanceContextType,
  id: string,
): NodeRuntimeStatus {
  if (currentSendLoading && startButNotFinishedNodeIds?.includes(id))
    return 'running'
  if (errorNodeIds?.includes(id)) return 'error'
  return successNodeIds?.includes(id) ? 'success' : 'idle'
}

export const AgentInstanceContext = createContext<AgentInstanceContextType>({
  addCanvasNode: () => () => undefined,
  showFormDrawer: undefined,
})
