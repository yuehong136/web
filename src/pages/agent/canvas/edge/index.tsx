import {
  BaseEdge,
  getBezierPath,
  useOptionsStore,
  type Edge,
  type EdgeProps,
} from '@xyflow/react'
import { memo, useContext, useMemo } from 'react'
import useGraphStore from '../../store'
import { cn } from '@/lib/utils'
import { NodeHandleId, Operator } from '../../constant'
import { AgentInstanceContext } from '../../context'
import { useCanvasState } from '../canvas-state'
import { useLastRun } from '../last-run'
import { EdgeTools } from './edge-tools'

/** The way the last run took. Inline, as some saved edges bring a colour of
 * their own that way. */
const TAKEN_STYLE = { strokeWidth: 2, stroke: 'var(--color-run-succeeded)' }

function InnerButtonEdge({
  id,
  source,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  target,
  style = {},
  markerEnd,
  selected,
  sourceHandleId,
}: EdgeProps<Edge>) {
  const isHovered = useGraphStore((state) => state.hoveredEdgeId === id)
  // Focused, or waiting for the node that is being picked for it.
  const isActive = useCanvasState(
    ({ focusedEdgeId, picker }) =>
      focusedEdgeId === id ||
      (picker?.target.kind === 'edge' && picker.target.edgeId === id),
  )
  const isEditable = useOptionsStore((state) => state.nodesConnectable)
  const isTaken = useLastRun(({ taken }) => taken.has(id))
  const isTargetPlaceholder = useGraphStore(
    (state) => state.getOperatorTypeFromId(target) === Operator.Placeholder,
  )

  const {
    currentSendLoading,
    startButNotFinishedNodeIds = [],
    successNodeIds = [],
  } = useContext(AgentInstanceContext)

  const isFlowing = useMemo(() => {
    if (!currentSendLoading || !source || !target) return false
    return (
      startButNotFinishedNodeIds.includes(target) &&
      successNodeIds.includes(source)
    )
  }, [
    currentSendLoading,
    source,
    startButNotFinishedNodeIds,
    successNodeIds,
    target,
  ])

  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  })

  const selectedStyle = useMemo(() => {
    return selected
      ? {
          strokeWidth: 2,
          stroke: 'var(--color-accent-solid)',
        }
      : {}
  }, [selected])

  const placeholderHighlightStyle = useMemo(() => {
    const isHighlighted = isTargetPlaceholder
    return isHighlighted
      ? {
          strokeWidth: 2,
          stroke: 'var(--color-accent-solid)',
        }
      : {}
  }, [isTargetPlaceholder])

  const showTools =
    (isHovered || isActive) &&
    isEditable &&
    sourceHandleId !== NodeHandleId.Tool &&
    sourceHandleId !== NodeHandleId.AgentBottom &&
    !target.startsWith(Operator.Tool) &&
    !isTargetPlaceholder

  const activeMarkerEnd =
    selected || isTargetPlaceholder
      ? 'url(#selected-marker)'
      : isTaken
        ? 'url(#taken-marker)'
        : markerEnd

  return (
    <>
      <BaseEdge
        path={edgePath}
        markerEnd={activeMarkerEnd}
        // A flowing edge (feeding a running node) wins over selection; its
        // stroke and reduced-motion-safe dash animation live in overrides.css.
        style={
          isFlowing
            ? style
            : {
                ...style,
                ...(isTaken && TAKEN_STYLE),
                ...selectedStyle,
                ...placeholderHighlightStyle,
              }
        }
        className={cn(
          'stroke-fg-disabled',
          isTaken && 'canvas-edge-taken',
          isFlowing && 'canvas-edge-flowing',
        )}
      />

      {showTools && <EdgeTools id={id} source={source} x={labelX} y={labelY} />}
    </>
  )
}

export const ButtonEdge = memo(InnerButtonEdge)
