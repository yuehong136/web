import { cn } from '@/lib/utils'
import type { HandleProps } from '@xyflow/react'
import { Handle, Position } from '@xyflow/react'
import { Plus } from 'lucide-react'
import { memo } from 'react'
import { NodeHandleId } from '../../constant'
import { useCanvasLocked } from '../../hooks/use-canvas-locked'
import { useIsPipeline } from '../../hooks/use-is-pipeline'
import useGraphStore from '../../store'
import {
  canOpenHandleDropdown,
  isPipelineHandleConnectable,
} from '../../utils/connection-handles'
import { openNodePicker } from '../canvas-state'

interface LeftEndHandleProps extends Omit<HandleProps, 'type' | 'position'> {
  nodeId: string
}

export const LeftEndHandle = memo(
  ({ nodeId, ...props }: LeftEndHandleProps) => {
    const isPipeline = useIsPipeline()
    const hasUpstreamConnection = useGraphStore((state) =>
      state.hasUpstreamNode(nodeId),
    )
    const locked = useCanvasLocked()
    const baseIsConnectable = !locked && (props.isConnectable ?? true)
    const isConnectable =
      baseIsConnectable &&
      isPipelineHandleConnectable({
        isPipeline,
        handleType: 'target',
        hasDownstreamConnection: false,
        hasUpstreamConnection,
      })

    return (
      <Handle
        type="target"
        position={Position.Left}
        id={NodeHandleId.End}
        isConnectable={isConnectable}
        className="!size-2 !border-none !bg-accent-solid"
        {...props}
      />
    )
  },
)

LeftEndHandle.displayName = 'LeftEndHandle'

interface CommonHandleProps extends HandleProps {
  nodeId: string
}

export const CommonHandle = memo(
  ({ nodeId, className, ...props }: CommonHandleProps) => {
    const hasDownstreamConnection = useGraphStore((state) =>
      state.hasDownstreamNode(nodeId),
    )
    const hasUpstreamConnection = useGraphStore((state) =>
      state.hasUpstreamNode(nodeId),
    )
    const isPipeline = useIsPipeline()
    const locked = useCanvasLocked()
    const baseIsConnectable = !locked && (props.isConnectable ?? true)
    const isConnectable =
      baseIsConnectable &&
      isPipelineHandleConnectable({
        isPipeline,
        handleType: props.type,
        hasDownstreamConnection,
        hasUpstreamConnection,
      })
    const canAddNode =
      baseIsConnectable &&
      canOpenHandleDropdown({
        isPipeline,
        handleType: props.type,
        hasDownstreamConnection,
        hasUpstreamConnection,
      })

    return (
      <Handle
        {...props}
        isConnectable={isConnectable}
        className={cn(
          'inline-flex items-center justify-center !border-none !bg-accent-solid',
          !locked && 'group-hover:!size-4 group-hover:!rounded-sm',
          className,
        )}
        onClick={(event) => {
          event.stopPropagation()
          if (!canAddNode) return
          openNodePicker(
            {
              kind: 'handle',
              source: {
                nodeId,
                id: props.id ?? undefined,
                type: props.type,
                position: props.position,
              },
            },
            event.currentTarget,
          )
        }}
      >
        {!locked && (
          <Plus className="pointer-events-none hidden size-3 text-accent-on-solid group-hover:inline-block" />
        )}
      </Handle>
    )
  },
)

CommonHandle.displayName = 'CommonHandle'
