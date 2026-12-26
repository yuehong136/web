import { MiniMap, useReactFlow, type Edge } from '@xyflow/react'
import { useCallback, useContext } from 'react'
import { AgentInstanceContext, nodeRunStatus } from '../../context'
import type { RAGFlowNodeType } from '../../types'
import { panDuration } from '../canvas-state'
import './mini-map.css'

const SIZE = { width: 168, height: 112 }

const KIND: Partial<Record<string, string>> = {
  noteNode: 'is-note',
  iterationNode: 'is-loop',
  loopNode: 'is-loop',
}

/** The whole flow at a glance, with the part in view and how the run goes.
 * Drag it, or press a place, to go there. */
export function MiniMapPanel({
  leaving,
  onLeft,
}: {
  leaving: boolean
  onLeft: () => void
}) {
  const flow = useReactFlow<RAGFlowNodeType, Edge>()
  const instance = useContext(AgentInstanceContext)
  const nodeClassName = useCallback(
    ({ id, type = '' }: RAGFlowNodeType) => {
      const status = nodeRunStatus(instance, id)
      return status === 'idle' ? (KIND[type] ?? '') : `is-${status}`
    },
    [instance],
  )
  return (
    <div
      data-leaving={leaving ? '' : undefined}
      onAnimationEnd={() => leaving && onLeft()}
    >
      <MiniMap
        className="canvas-mini-map"
        style={SIZE}
        nodeClassName={nodeClassName}
        nodeBorderRadius={12}
        maskStrokeWidth={1}
        pannable
        zoomable
        onClick={(_, { x, y }) =>
          void flow.setCenter(x, y, {
            zoom: flow.getZoom(),
            duration: panDuration(),
          })
        }
      />
    </div>
  )
}
