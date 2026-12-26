import { memo, useMemo, type ComponentProps, type ReactNode } from 'react'
import { ConnectionMode, Controls, ReactFlow, type Edge } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import './overrides.css'
import './controls.css'
import { useTranslation } from 'react-i18next'
import { AgentBackground } from '@/components/canvas/background'
import Spotlight from '@/components/spotlight'
import { useIsDarkTheme } from '@/themes'
import { useBeforeDelete } from '../hooks/use-before-delete'
import { useCanvasLocked } from '../hooks/use-canvas-locked'
import { useSelectCanvasData } from '../hooks/use-select-canvas-data'
import { useValidateConnection } from '../hooks/use-validate-connection'
import useGraphStore from '../store'
import type { RAGFlowNodeType } from '../types'
import {
  matchesTraceNode,
  TraceCanvasContext,
} from '../features/trace-workbench/components/trace-node-locator'
import { AddControls } from './add-controls'
import { flowKeyboard } from './flow-keyboard'
import { HistoryControls } from './history-controls'
import { CanvasMiniMap } from './mini-map'
import { edgeTypes, nodeTypes } from './node-types'
import { ViewControls } from './view-controls'
import { FIT_VIEW, MIN_ZOOM, NODE_ORIGIN } from './viewport'

const defaultEdgeOptions = {
  type: 'buttonEdge',
  markerEnd: 'logo',
  zIndex: 1001,
}

const reactFlowProOptions = { hideAttribution: true }

const deleteKeyCode = ['Delete', 'Backspace']

// Utilities outrank xyflow's `@layer xyflow` rules (see
// styles/layer-order.css), so the floating bar is styled here. What is in it
// is styled in controls.css.
const controlsClassName =
  'canvas-controls h-auto w-auto items-center gap-space-2xs rounded-radius-lg border border-line-subtle bg-raised p-space-2xs text-fg-muted shadow-elevation-medium'

type FlowProps = ComponentProps<typeof ReactFlow<RAGFlowNodeType, Edge>>

interface CanvasFlowProps
  extends
    Required<
      Pick<
        FlowProps,
        | 'onConnect'
        | 'onConnectStart'
        | 'onConnectEnd'
        | 'onMove'
        | 'onNodeClick'
        | 'onPaneClick'
        | 'onInit'
      >
    >,
    ComponentProps<typeof AddControls> {
  running: boolean
}

/**
 * The flow surface: the one component that renders whenever a node moves. The
 * panels, dialogs and run controllers around it do not read the graph while
 * rendering, so a dragged node costs a render of this component and that node.
 */
export const CanvasFlow = memo(function CanvasFlow({
  running,
  onAddNode,
  onAddNote,
  ...handlers
}: CanvasFlowProps) {
  const { t } = useTranslation()
  const isDark = useIsDarkTheme()
  const locked = useCanvasLocked()
  const canvasData = useSelectCanvasData()
  const isValidConnection = useValidateConnection()
  const { handleBeforeDelete } = useBeforeDelete()
  const ariaLabelConfig = useMemo(
    () => ({
      'controls.ariaLabel': t('agent.canvas.controls.label'),
      'minimap.ariaLabel': t('agent.canvas.controls.miniMap'),
    }),
    [t],
  )

  return (
    <ReactFlow
      {...canvasData}
      {...flowKeyboard}
      {...handlers}
      connectionMode={ConnectionMode.Loose}
      fitView
      fitViewOptions={FIT_VIEW}
      minZoom={MIN_ZOOM}
      nodeTypes={nodeTypes}
      edgeTypes={edgeTypes}
      nodeOrigin={NODE_ORIGIN}
      isValidConnection={isValidConnection}
      className="h-full"
      // xyflow 13 infers the scheme from the DOM; pin the app's resolved one.
      forceColorMode={isDark ? 'dark' : 'light'}
      // v13 raises edges of selected nodes by default; keep v12 layering.
      elevateEdgesOnSelect={false}
      defaultEdgeOptions={defaultEdgeOptions}
      // The library deletes what was selected before the canvas was locked.
      deleteKeyCode={locked ? null : deleteKeyCode}
      onBeforeDelete={handleBeforeDelete}
      proOptions={reactFlowProOptions}
      ariaLabelConfig={ariaLabelConfig}
    >
      <AgentBackground />
      {/* The glow is an AI moment: only while a run is in progress. */}
      {running ? (
        <Spotlight className="z-0" opcity={0.7} coverage={70} />
      ) : null}
      <CanvasMiniMap />
      <Controls
        position="bottom-center"
        orientation="horizontal"
        showZoom={false}
        showFitView={false}
        showInteractive={false}
        className={controlsClassName}
      >
        <ViewControls />
        <span aria-hidden className="canvas-controls-gap" />
        <HistoryControls locked={locked} />
        <AddControls onAddNode={onAddNode} onAddNote={onAddNote} />
      </Controls>
    </ReactFlow>
  )
})

type TraceCanvas = NonNullable<
  ComponentProps<typeof TraceCanvasContext>['value']
>

/** Follows the graph for the run log's "locate" links; `children` stay as drawn. */
export function TraceCanvasProvider({
  canvasId,
  locate,
  children,
}: Pick<TraceCanvas, 'canvasId' | 'locate'> & { children: ReactNode }) {
  const nodes = useGraphStore((state) => state.nodes)
  const value = useMemo<TraceCanvas>(
    () => ({
      canvasId,
      canLocate: (target) =>
        nodes.some((node) => matchesTraceNode(node, target)),
      locate,
    }),
    [canvasId, locate, nodes],
  )
  return <TraceCanvasContext value={value}>{children}</TraceCanvasContext>
}
