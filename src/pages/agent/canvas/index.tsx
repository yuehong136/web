import { prefersLessData, whenSettled } from '@/lib/idle'
import type { Edge, ReactFlowInstance, XYPosition } from '@xyflow/react'
import { NotebookPen } from 'lucide-react'
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  type RefObject,
} from 'react'
import { EditorColumns } from '../components/editor-columns'
import { useEditorColumns } from '../components/editor-columns/use-editor-columns'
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
import { AgentInstanceContext } from '../context'
import { clearScriptDrafts } from '../form/code/script-drafts'
import { startHistory } from '../history/graph-history'
import { useAddNode } from '../hooks/use-add-node'
import { useCanvasLocked } from '../hooks/use-canvas-locked'
import { useCanvasShortcuts } from '../hooks/use-canvas-shortcuts'
import { useConnectionDrag } from '../hooks/use-connection-drag'
import {
  useHideFormOnSelectionElsewhere,
  useHideFormSheetOnNodeDeletion,
  useShowDrawer,
} from '../hooks/use-show-drawer'
import { useMoveNote } from '../hooks/use-move-note'
import { useOpenNodeInView } from '../hooks/use-open-node-in-view'
import { usePlaceholderManager } from '../hooks/use-placeholder-manager'
import useGraphStore from '../store'
import type { RAGFlowNodeType } from '../types'
import {
  closeNodePicker,
  editNote,
  openNodePicker,
  resetCanvasState,
  useCanvasState,
} from './canvas-state'
import { pasteClipboard } from './clipboard'
import { CanvasContextMenu } from './context-menu'
import { escapeFromNode } from './escape'
import { CanvasFlow, TraceCanvasProvider } from './flow'
import { clearLastRun, followRun } from './last-run'
import { NodePicker, warmNodePicker } from './node-picker'
import {
  ClickedNodeForm,
  PipelineWorkbench,
  RuntimeWorkbench,
  SingleDebugSheet,
  warmCanvasPanels,
} from './panels'
import { fitAll, goToNode } from './viewport'
import { useParams } from 'react-router-dom'

/** The arrow heads of the edges; a marker cannot take the stroke's colour. */
const ARROWS = [
  ['selected-marker', 'var(--color-accent-solid)'],
  ['taken-marker', 'var(--color-run-succeeded)'],
  ['logo', 'var(--color-fg-disabled)'],
] as const

const NO_NODE_IDS: string[] = []
const NO_ELAPSED: Record<string, number> = {}

function middleOf(canvas: RefObject<HTMLElement | null>): XYPosition {
  const { left, top, width, height } =
    canvas.current?.getBoundingClientRect() ?? new DOMRect()
  return { x: left + width / 2, y: top + height / 2 }
}

const openPickerFrom = (event: ReactMouseEvent<HTMLElement>) =>
  openNodePicker({ kind: 'canvas' }, event.currentTarget)

interface AgentCanvasProps {
  editorMode: 'agent' | 'pipeline'
  /** Stands to the right of the canvas while no panel does. */
  rail?: ReactNode
  railOpen?: boolean
  /** Whether a panel stands where the rail is. */
  onRailCovered?: (covered: boolean) => void
  runtimeWorkbenchOpen: boolean
  runtimeWorkbenchView: string
  onRuntimeWorkbenchOpenChange: (open: boolean) => void
  onRuntimeWorkbenchViewChange: (view: string) => void
  onRuntimeSummaryChange?: (
    summary: RuntimeWorkbenchSummary | PipelineWorkbenchSummary,
  ) => void
}

export default function AgentCanvas({
  editorMode,
  rail,
  railOpen = true,
  onRailCovered,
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

  const {
    onNodeClick,
    formDrawerVisible: formOpen,
    formOpening,
    hideFormDrawer,
    showFormDrawer,
    openNodeForm,
  } = useShowDrawer({
    onOpenSingleDebug: handleShowSingleDebug,
  })
  const columns = useEditorColumns({
    form: formOpen ? formOpening : undefined,
    run: runtimeWorkbenchOpen,
    rail: Boolean(rail) && railOpen,
  })
  const { canvasSize, stacked } = columns
  // Docked beside the canvas or floating over the page, a panel hides the rail.
  const railCovered = columns.formShown || runtimeWorkbenchOpen
  useEffect(() => onRailCovered?.(railCovered), [onRailCovered, railCovered])
  useOpenNodeInView(reactFlowInstance, columns)

  const { addCanvasNode, addNoteNode } = useAddNode(reactFlowInstance)

  const { ref, showImage, hideImage, imgVisible } = useMoveNote()

  useHideFormSheetOnNodeDeletion({ hideFormDrawer })
  useHideFormOnSelectionElsewhere(hideFormDrawer)
  // The page has read the graph by now: that is where the first undo stops.
  useEffect(startHistory, [])
  useEffect(
    () => () => {
      resetCanvasState()
      clearScriptDrafts()
      clearLastRun()
    },
    [],
  )

  useEffect(
    () =>
      useCanvasState.subscribe(({ inspected, dismissals }, before) => {
        if (dismissals !== before.dismissals) hideFormDrawer()
        if (!inspected || inspected === before.inspected) return
        const { nodeId, toolId } = inspected
        useGraphStore.getState().selectNodeIds([nodeId])
        if (reactFlowInstance)
          goToNode(reactFlowInstance, nodeId, canvasSize({ form: true }))
        openNodeForm(nodeId, toolId)
      }),
    [canvasSize, hideFormDrawer, openNodeForm, reactFlowInstance],
  )

  const addNodeAt = useCallback(
    (point?: XYPosition) =>
      openNodePicker({ kind: 'canvas', point }, point ?? middleOf(canvas)),
    [],
  )
  const addNoteAt = useCallback(
    ({ x, y }: XYPosition) => {
      const id = addNoteNode({ clientX: x, clientY: y })
      if (!id) return
      useGraphStore.getState().selectNodeIds([id])
      editNote(id)
    },
    [addNoteNode],
  )
  const startNote = useCallback(
    (event: ReactMouseEvent<HTMLElement>) => {
      // Pressed with the keyboard, there is no pointer to place it with.
      if (event.detail) showImage(event)
      else addNoteAt(middleOf(canvas))
    },
    [showImage, addNoteAt],
  )
  const locked = useCanvasLocked()
  useCanvasShortcuts({
    canvas,
    flow: reactFlowInstance,
    locked,
    onAddNode: addNodeAt,
    onReplaced: hideFormDrawer,
  })

  const {
    removePlaceholderNode,
    onNodeCreated,
    setCreatedPlaceholderRef,
    checkAndRemoveExistingPlaceholder,
  } = usePlaceholderManager(reactFlowInstance)

  const { onConnectStart, onConnectEnd, handleConnect } = useConnectionDrag({
    onConnect,
    setCreatedPlaceholderRef,
    checkAndRemoveExistingPlaceholder,
    reactFlowInstance,
  })

  const handleCloseSingleDebug = useCallback(() => {
    setSingleDebugNodeId(null)
  }, [])

  // 画布点击处理
  const onPaneClick = useCallback(
    (event: ReactMouseEvent) => {
      hideFormDrawer()
      if (imgVisible) {
        addNoteAt({ x: event.clientX, y: event.clientY })
        hideImage()
      }
    },
    [hideFormDrawer, imgVisible, addNoteAt, hideImage],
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

  // Kept outside React for the readers of one node or edge: the open form and
  // the canvas must not render with every event.
  const { logEvents, loading: runLoading } = agentRuntimeController
  useEffect(() => followRun(logEvents, runLoading), [logEvents, runLoading])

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

  const held = locked ? 'locked' : railSendLoading ? 'running' : undefined
  useEffect(() => useCanvasState.setState({ held }), [held])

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
      goToNode(
        reactFlowInstance,
        id,
        canvasSize(stacked ? { run: false } : undefined),
      )
      element.focus({ preventScroll: true })
      if (element.ownerDocument.activeElement !== element) return false
      // Beside the canvas the log stays open, for the next step one looks at.
      if (stacked) onRuntimeWorkbenchOpenChange(false)
      return true
    },
    [canvasSize, onRuntimeWorkbenchOpenChange, reactFlowInstance, stacked],
  )

  return (
    <AgentInstanceContext.Provider value={instance}>
      <EditorColumns columns={columns} rail={rail}>
        <div
          ref={canvas}
          className="agent-canvas h-full w-full bg-sunken"
          onPointerEnter={warmNodePicker}
          onFocus={warmNodePicker}
          onKeyDownCapture={(event) =>
            escapeFromNode(event, columns.docked ? hideFormDrawer : undefined)
          }
        >
          {/* SVG 标记定义 - 仅用于声明 <defs>，不参与交互或布局 */}
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width={0}
            height={0}
            style={{ position: 'absolute', pointerEvents: 'none' }}
            aria-hidden
          >
            <defs>
              {ARROWS.map(([id, fill]) => (
                <marker
                  key={id}
                  fill={fill}
                  id={id}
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
              ))}
            </defs>
          </svg>

          <CanvasContextMenu
            locked={locked}
            onDebug={handleShowSingleDebug}
            onAddNode={addNodeAt}
            onAddNote={addNoteAt}
            onPaste={(point) => {
              if (
                reactFlowInstance &&
                pasteClipboard(point, reactFlowInstance.screenToFlowPosition)
              )
                hideFormDrawer()
            }}
            onFitView={() => {
              if (reactFlowInstance) fitAll(reactFlowInstance)
            }}
          >
            <CanvasFlow
              running={Boolean(railSendLoading)}
              onAddNode={openPickerFrom}
              onAddNote={startNote}
              onConnect={handleConnect}
              onConnectStart={onConnectStart}
              onConnectEnd={onConnectEnd}
              onMove={closeNodePicker}
              onNodeClick={onNodeClick}
              onPaneClick={onPaneClick}
              onInit={setReactFlowInstance}
            />
          </CanvasContextMenu>

          {imgVisible && (
            <div
              ref={ref}
              className="pointer-events-none absolute z-10 rounded-radius-md border-2 border-warning-solid bg-warning-soft p-space-xs text-warning-fg shadow-elevation-medium"
            >
              <NotebookPen aria-hidden className="size-icon-sm" />
            </div>
          )}
        </div>
      </EditorColumns>
      <NodePicker
        flow={reactFlowInstance}
        addCanvasNode={addCanvasNode}
        onNodeCreated={onNodeCreated}
        onDismissDrop={removePlaceholderNode}
      />

      <AgentInstanceContext.Provider value={actions}>
        <ClickedNodeForm
          open={columns.formShown}
          onClose={hideFormDrawer}
          canvasId={canvasId}
          dock={
            columns.docks
              ? {
                  element: columns.slot,
                  width: columns.form,
                  max: columns.formMax,
                }
              : undefined
          }
          width={columns.docks ? undefined : columns.run}
          opening={formOpening}
        />
      </AgentInstanceContext.Provider>

      {isPipelineMode ? (
        <PipelineWorkbench
          open={runtimeWorkbenchOpen}
          view={runtimeWorkbenchView as PipelineWorkbenchView}
          controller={pipelineController}
          width={columns.run}
          onOpenChange={onRuntimeWorkbenchOpenChange}
          onViewChange={onRuntimeWorkbenchViewChange}
        />
      ) : (
        <TraceCanvasProvider canvasId={canvasId} locate={locateTraceNode}>
          <RuntimeWorkbench
            open={runtimeWorkbenchOpen}
            view={runtimeWorkbenchView as RuntimeWorkbenchView}
            controller={agentRuntimeController}
            width={columns.run}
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
  )
}
