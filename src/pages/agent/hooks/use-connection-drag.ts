import type {
  Connection,
  Edge,
  HandleType,
  OnConnectEnd,
  OnConnectStart,
  ReactFlowInstance,
} from '@xyflow/react'
import { useCallback, useRef } from 'react'
import { closeNodePicker, openNodePicker } from '../canvas/canvas-state'
import { Operator, PLACEHOLDER_NODE_WIDTH } from '../constant'
import { useIsPipeline } from './use-is-pipeline'
import type { RAGFlowNodeType } from '../types'
import {
  canStartConnectionDrag,
  getConnectionStartPosition,
  hasValidHandleDirection,
  violatesPipelineSingleConnection,
} from '../utils/connection-handles'
import useGraphStore from '../store'
import { useAddNode } from './use-add-node'

interface ConnectionStartParams {
  nodeId: string
  handleId: string
  handleType: HandleType
}

/**
 * Starts, drops and establishes connections. One dropped on the empty canvas
 * leaves a stand-in node there and asks what it should become.
 */
export const useConnectionDrag = ({
  onConnect,
  setCreatedPlaceholderRef,
  checkAndRemoveExistingPlaceholder,
  reactFlowInstance,
}: {
  onConnect: (connection: Connection) => void
  setCreatedPlaceholderRef: (nodeId: string | null) => void
  checkAndRemoveExistingPlaceholder: () => void
  reactFlowInstance?: ReactFlowInstance<RAGFlowNodeType, Edge>
}) => {
  // Reference for whether connection is established
  const isConnectedRef = useRef(false)
  // Reference for connection start parameters
  const connectionStartRef = useRef<ConnectionStartParams | null>(null)
  // Reference to track mouse position for click detection
  const mouseStartPosRef = useRef<{ x: number; y: number } | null>(null)

  const { addCanvasNode } = useAddNode(reactFlowInstance)
  const isPipeline = useIsPipeline()

  /**
   * Connection start handler function
   */
  const onConnectStart: OnConnectStart = useCallback((event, params) => {
    isConnectedRef.current = false

    // Record mouse start position to detect click vs drag
    if ('clientX' in event && 'clientY' in event) {
      mouseStartPosRef.current = { x: event.clientX, y: event.clientY }
    }

    if (
      params &&
      params.nodeId &&
      params.handleId &&
      params.handleType &&
      canStartConnectionDrag(params.handleType)
    ) {
      connectionStartRef.current = {
        nodeId: params.nodeId,
        handleId: params.handleId,
        handleType: params.handleType,
      }
    } else {
      connectionStartRef.current = null
    }
  }, [])

  /**
   * Connection end handler function
   */
  const onConnectEnd: OnConnectEnd = useCallback(
    (event) => {
      if ('clientX' in event && 'clientY' in event) {
        const { clientX, clientY } = event

        if (!isConnectedRef.current && connectionStartRef.current) {
          // Check mouse movement distance to distinguish click from drag
          let isHandleClick = false
          if (mouseStartPosRef.current) {
            const movementDistance = Math.sqrt(
              Math.pow(clientX - mouseStartPosRef.current.x, 2) +
                Math.pow(clientY - mouseStartPosRef.current.y, 2),
            )
            isHandleClick = movementDistance < 5 // Consider clicks within 5px as handle clicks
          }

          closeNodePicker()
          if (isHandleClick) {
            connectionStartRef.current = null
            mouseStartPosRef.current = null
            return
          }

          // Check and remove existing placeholder-node before creating new one
          checkAndRemoveExistingPlaceholder()

          // Create placeholder node and establish connection
          const mockEvent = { clientX, clientY }
          const contextData = {
            nodeId: connectionStartRef.current.nodeId,
            id: connectionStartRef.current.handleId,
            position: getConnectionStartPosition(
              connectionStartRef.current.handleId,
            ),
          }

          // Use Placeholder operator to create node
          const newNodeId = addCanvasNode(
            Operator.Placeholder,
            contextData,
          )(mockEvent)

          if (newNodeId && reactFlowInstance) {
            setCreatedPlaceholderRef(newNodeId)
            // The picker opens beside the stand-in, which hangs from the
            // pointer by the middle of its top edge.
            const half =
              (PLACEHOLDER_NODE_WIDTH / 2) * reactFlowInstance.getZoom()
            openNodePicker(
              { kind: 'drop', placeholderId: newNodeId },
              { x: clientX + half, y: clientY },
            )
          }

          // Reset connection state
          connectionStartRef.current = null
          mouseStartPosRef.current = null
        }
      }
    },
    [
      checkAndRemoveExistingPlaceholder,
      addCanvasNode,
      reactFlowInstance,
      setCreatedPlaceholderRef,
    ],
  )

  /**
   * Connection establishment handler function
   */
  const handleConnect = useCallback(
    (connection: Connection) => {
      if (!hasValidHandleDirection(connection)) {
        isConnectedRef.current = false
        return
      }

      const { hasDownstreamNode, hasUpstreamNode } = useGraphStore.getState()
      if (
        violatesPipelineSingleConnection({
          isPipeline,
          sourceHasDownstreamConnection: hasDownstreamNode(connection.source),
          targetHasUpstreamConnection: hasUpstreamNode(connection.target),
        })
      ) {
        isConnectedRef.current = false
        return
      }

      onConnect(connection)
      isConnectedRef.current = true
    },
    [isPipeline, onConnect],
  )

  return { onConnectStart, onConnectEnd, handleConnect }
}
