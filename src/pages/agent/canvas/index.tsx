import { useSetModalState } from '@/hooks/common-hooks'
import { prefersLessData, whenSettled } from '@/lib/idle'
import { Position, type Edge, type ReactFlowInstance } from '@xyflow/react'
import { NotebookPen } from 'lucide-react'
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
} from 'react'
import {
  matchesTraceNode,
  type TraceNodeTarget,
} from '../features/trace-workbench/components/trace-node-locator'
import {
  RuntimeWorkbenchView,
  type RuntimeWorkbenchSummary,
} from '../features/runtime-workbench/types'
import { useAgentRuntimeWorkbench } from '../features/runtime-workbench/hooks/use-agent-runtime-workbench'
import {
  PipelineWorkbenchView,
  type PipelineWorkbenchSummary,
} from '../features/pipeline-workbench/types'
import { usePipelineWorkbench } from '../features/pipeline-workbench/hooks/use-pipeline-workbench'
import { AgentInstanceContext, HandleContext } from '../context'
import { useAddNode } from '../hooks/use-add-node'
import { useConnectionDrag } from '../hooks/use-connection-drag'
import { useDropdownPosition } from '../hooks/use-dropdown-position'
import {
  useHideFormSheetOnNodeDeletion,
  useShowDrawer,
} from '../hooks/use-show-drawer'
import { useMoveNote } from '../hooks/use-move-note'
import { usePlaceholderManager } from '../hooks/use-placeholder-manager'
import useGraphStore from '../store'
import { DropdownProvider, useDropdownManager } from './context'
import type { RAGFlowNodeType } from '../types'
import { NextStepDropdown } from './node/dropdown/next-step-dropdown'
import { CanvasContextMenu } from './context-menu'
import { CanvasFlow, TraceCanvasProvider } from './flow'
import {
  ClickedNodeForm,
  PipelineWorkbench,
  RuntimeWorkbench,
  SingleDebugSheet,
  warmCanvasPanels,
} from './panels'
import { useParams } from 'react-router-dom'

const NO_NODE_IDS: string[] = []
const NO_ELAPSED: Record<string, number> = {}

interface AgentCanvasProps {
  editorMode: 'agent' | 'pipeline'
  runtimeWorkbenchOpen: boolean
  runtimeWorkbenchView: string
  onRuntimeWorkbenchOpenChange: (open: boolean) => void
  onRuntimeWorkbenchViewChange: (view: string) => void
  onRuntimeSummaryChange?: (
    summary: RuntimeWorkbenchSummary | PipelineWorkbenchSummary,
  ) => void
}

function AgentCanvasInner({
  editorMode,
  runtimeWorkbenchOpen,
  runtimeWorkbenchView,
  onRuntimeWorkbenchOpenChange,
  onRuntimeWorkbenchViewChange,
  onRuntimeSummaryChange,
}: AgentCanvasProps) {
  const { id: canvasId } = useParams<{ id: string }>()

  const canvas = useRef<HTMLDivElement>(null)
  const onConnect = useGraphStore((state) => state.onConnect)
  const [reactFlowInstance, setReactFlowInstance] =
    useState<ReactFlowInstance<RAGFlowNodeType, Edge>>()
  const [singleDebugNodeId, setSingleDebugNodeId] = useState<string | null>(
    null,
  )

  const handleShowSingleDebug = useCallback((nodeId: string) => {
    setSingleDebugNodeId(nodeId)
  }, [])

  const { onNodeClick, formDrawerVisible, hideFormDrawer, showFormDrawer } =
    useShowDrawer({
      onOpenSingleDebug: handleShowSingleDebug,
    })

  const { addCanvasNode, addNoteNode } = useAddNode(reactFlowInstance)

  const { ref, showImage, hideImage, imgVisible } = useMoveNote()

  useHideFormSheetOnNodeDeletion({ hideFormDrawer })
  // 下拉菜单状态
  const { visible, hideModal, showModal } = useSetModalState()
  const [dropdownPosition, setDropdownPosition] = useState({ x: 0, y: 0 })

  const { clearActiveDropdown } = useDropdownManager()

  const {
    removePlaceholderNode,
    onNodeCreated,
    setCreatedPlaceholderRef,
    checkAndRemoveExistingPlaceholder,
  } = usePlaceholderManager(reactFlowInstance)

  const { calculateDropdownPosition } = useDropdownPosition(reactFlowInstance)

  const {
    onConnectStart,
    onConnectEnd,
    handleConnect,
    getConnectionStartContext,
    shouldPreventClose,
    onMove,
    nodeId,
  } = useConnectionDrag(
    onConnect,
    showModal,
    hideModal,
    setDropdownPosition,
    setCreatedPlaceholderRef,
    calculateDropdownPosition,
    removePlaceholderNode,
    clearActiveDropdown,
    checkAndRemoveExistingPlaceholder,
    reactFlowInstance,
  )

  const handleCloseSingleDebug = useCallback(() => {
    setSingleDebugNodeId(null)
  }, [])

  // 画布点击处理
  const onPaneClick = useCallback(
    (event: ReactMouseEvent) => {
      hideFormDrawer()
      if (visible && !shouldPreventClose()) {
        removePlaceholderNode()
        hideModal()
        clearActiveDropdown()
      }
      if (imgVisible) {
        addNoteNode(event)
        hideImage()
      }
    },
    [
      hideFormDrawer,
      visible,
      shouldPreventClose,
      hideModal,
      clearActiveDropdown,
      removePlaceholderNode,
      imgVisible,
      addNoteNode,
      hideImage,
    ],
  )

  const isPipelineMode = editorMode === 'pipeline'

  // After the graph itself is up, fetch the panels a click will ask for.
  useEffect(() => {
    if (prefersLessData()) return
    let stop = () => {}
    const cancel = whenSettled(() => {
      stop = warmCanvasPanels(editorMode)
    })
    return () => {
      cancel()
      stop()
    }
  }, [editorMode])

  const agentRuntimeController = useAgentRuntimeWorkbench({
    canvasId,
    currentView: isPipelineMode
      ? RuntimeWorkbenchView.RUN
      : (runtimeWorkbenchView as RuntimeWorkbenchView),
    onViewChange: onRuntimeWorkbenchViewChange,
    onSummaryChange: isPipelineMode ? undefined : onRuntimeSummaryChange,
  })

  const pipelineController = usePipelineWorkbench({
    canvasId,
    currentView: isPipelineMode
      ? (runtimeWorkbenchView as PipelineWorkbenchView)
      : PipelineWorkbenchView.RUN,
    onViewChange: onRuntimeWorkbenchViewChange,
    onSummaryChange: isPipelineMode ? onRuntimeSummaryChange : undefined,
  })

  const railLastNodeId = isPipelineMode
    ? undefined
    : agentRuntimeController.lastNodeId
  const railSendLoading = isPipelineMode
    ? pipelineController.loading
    : agentRuntimeController.loading
  const railStartButNotFinishedNodeIds = isPipelineMode
    ? NO_NODE_IDS
    : agentRuntimeController.startButNotFinishedNodeIds
  const railSuccessNodeIds = isPipelineMode
    ? NO_NODE_IDS
    : agentRuntimeController.successNodeIds
  const railErrorNodeIds = isPipelineMode
    ? NO_NODE_IDS
    : agentRuntimeController.errorNodeIds
  const railNodeElapsedMap = isPipelineMode
    ? NO_ELAPSED
    : agentRuntimeController.nodeElapsedMap

  // Every node and edge reads this context: a new value draws all of them.
  const actions = useMemo(
    () => ({ addCanvasNode, showFormDrawer }),
    [addCanvasNode, showFormDrawer],
  )
  const instance = useMemo(
    () => ({
      ...actions,
      lastNode: railLastNodeId,
      currentSendLoading: railSendLoading,
      startButNotFinishedNodeIds: railStartButNotFinishedNodeIds,
      successNodeIds: railSuccessNodeIds,
      errorNodeIds: railErrorNodeIds,
      nodeElapsedMap: railNodeElapsedMap,
    }),
    [
      actions,
      railErrorNodeIds,
      railLastNodeId,
      railNodeElapsedMap,
      railSendLoading,
      railStartButNotFinishedNodeIds,
      railSuccessNodeIds,
    ],
  )

  const locateTraceNode = useCallback(
    (target: TraceNodeTarget) => {
      const { id } = target
      // Match the current graph by identity. Never dispatch a node click,
      // run its action or select it for deletion while inspecting a log.
      const node = reactFlowInstance?.getNode(id)
      const element = Array.from(
        canvas.current?.querySelectorAll<HTMLElement>(
          '.react-flow__node[data-id]',
        ) ?? [],
      ).find((candidate) => candidate.dataset.id === id)
      if (
        !reactFlowInstance ||
        !node ||
        !matchesTraceNode(node, target) ||
        !element
      )
        return false
      void reactFlowInstance.fitView({
        nodes: [node],
        maxZoom: 1,
        padding: 0.3,
      })
      element.focus({ preventScroll: true })
      if (element.ownerDocument.activeElement !== element) return false
      onRuntimeWorkbenchOpenChange(false)
      return true
    },
    [onRuntimeWorkbenchOpenChange, reactFlowInstance],
  )

  return (
    <div ref={canvas} className="agent-canvas h-full w-full bg-sunken">
      {/* SVG 标记定义 - 仅用于声明 <defs>，不参与交互或布局 */}
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width={0}
        height={0}
        style={{ position: 'absolute', pointerEvents: 'none' }}
        aria-hidden
      >
        <defs>
          <marker
            fill="var(--color-accent-solid)"
            id="selected-marker"
            viewBox="0 0 40 40"
            refX="8"
            refY="5"
            markerUnits="strokeWidth"
            markerWidth="20"
            markerHeight="20"
            orient="auto-start-reverse"
          >
            <path d="M 0 0 L 10 5 L 0 10 z" />
          </marker>
          <marker
            fill="var(--color-fg-disabled)"
            id="logo"
            viewBox="0 0 40 40"
            refX="8"
            refY="5"
            markerUnits="strokeWidth"
            markerWidth="20"
            markerHeight="20"
            orient="auto-start-reverse"
          >
            <path d="M 0 0 L 10 5 L 0 10 z" />
          </marker>
        </defs>
      </svg>

      <AgentInstanceContext.Provider value={instance}>
        <CanvasContextMenu onDebug={handleShowSingleDebug}>
          <CanvasFlow
            running={Boolean(railSendLoading)}
            onAddNote={showImage}
            onConnect={handleConnect}
            onConnectStart={onConnectStart}
            onConnectEnd={onConnectEnd}
            onMove={onMove}
            onNodeClick={onNodeClick}
            onPaneClick={onPaneClick}
            onInit={setReactFlowInstance}
          />
        </CanvasContextMenu>
        {/* 下拉节点选择菜单 */}
        {visible && (
          <HandleContext.Provider
            value={
              getConnectionStartContext() || {
                nodeId: '',
                id: '',
                type: 'source',
                position: Position.Right,
                isFromConnectionDrag: true,
              }
            }
          >
            <NextStepDropdown
              hideModal={() => {
                removePlaceholderNode()
                hideModal()
                clearActiveDropdown()
              }}
              position={dropdownPosition}
              onNodeCreated={onNodeCreated}
              nodeId={nodeId}
            />
          </HandleContext.Provider>
        )}

        <NotebookPen
          className={`absolute hidden size-6 ${imgVisible ? 'block' : ''}`}
          ref={ref}
        />

        {formDrawerVisible && (
          <AgentInstanceContext.Provider value={actions}>
            <ClickedNodeForm
              open={formDrawerVisible}
              onClose={hideFormDrawer}
              runtimeDrawerVisible={runtimeWorkbenchOpen}
              canvasId={canvasId}
            />
          </AgentInstanceContext.Provider>
        )}

        {isPipelineMode ? (
          <PipelineWorkbench
            open={runtimeWorkbenchOpen}
            view={runtimeWorkbenchView as PipelineWorkbenchView}
            controller={pipelineController}
            onOpenChange={onRuntimeWorkbenchOpenChange}
            onViewChange={onRuntimeWorkbenchViewChange}
          />
        ) : (
          <TraceCanvasProvider canvasId={canvasId} locate={locateTraceNode}>
            <RuntimeWorkbench
              open={runtimeWorkbenchOpen}
              view={runtimeWorkbenchView as RuntimeWorkbenchView}
              controller={agentRuntimeController}
              onOpenChange={onRuntimeWorkbenchOpenChange}
              onViewChange={onRuntimeWorkbenchViewChange}
            />
          </TraceCanvasProvider>
        )}

        <SingleDebugSheet
          open={Boolean(singleDebugNodeId)}
          canvasId={canvasId}
          componentId={singleDebugNodeId ?? undefined}
          onClose={handleCloseSingleDebug}
        />
      </AgentInstanceContext.Provider>
    </div>
  )
}

export default function AgentCanvas(props: AgentCanvasProps) {
  return (
    <DropdownProvider>
      <AgentCanvasInner {...props} />
    </DropdownProvider>
  )
}
