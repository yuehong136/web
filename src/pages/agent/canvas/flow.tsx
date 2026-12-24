import { memo, useMemo, type ComponentProps, type ReactNode } from 'react'
import {
  ConnectionMode,
  ControlButton,
  Controls,
  ReactFlow,
  type Edge,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import './overrides.css'
import { NotebookPen } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { AgentBackground } from '@/components/canvas/background'
import Spotlight from '@/components/spotlight'
import {
  TooltipContent,
  TooltipProvider,
  TooltipRoot,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { useIsDarkTheme } from '@/themes'
import { useBeforeDelete } from '../hooks/use-before-delete'
import { useSelectCanvasData } from '../hooks/use-select-canvas-data'
import { useValidateConnection } from '../hooks/use-validate-connection'
import useGraphStore from '../store'
import type { RAGFlowNodeType } from '../types'
import {
  matchesTraceNode,
  TraceCanvasContext,
} from '../features/trace-workbench/components/trace-node-locator'
import { edgeTypes, nodeTypes } from './node-types'

const defaultEdgeOptions = {
  type: 'buttonEdge',
  markerEnd: 'logo',
  zIndex: 1001,
}

const nodeOrigin: [number, number] = [0.5, 0]

const reactFlowProOptions = { hideAttribution: true }

const deleteKeyCode = ['Delete', 'Backspace']

// Utilities outrank xyflow's `@layer xyflow` rules (see
// styles/layer-order.css), so the floating bar is styled here.
const controlsClassName = cn(
  'h-auto w-auto items-center gap-space-2xs rounded-radius-lg border border-line-subtle bg-raised p-space-2xs text-fg-muted shadow-elevation-medium',
  '[&>button]:size-7 [&>button]:rounded-radius-md [&>button]:border-0 [&>button]:bg-transparent [&>button]:p-0 [&>button]:text-inherit [&>button]:transition-colors motion-reduce:[&>button]:transition-none',
  '[&>button:hover]:bg-fill-hover [&>button:hover]:text-fg [&>button:focus-visible]:outline-2 [&>button:focus-visible]:outline-line-focus',
  '[&>button>svg]:size-icon-xs',
)

type FlowProps = ComponentProps<typeof ReactFlow<RAGFlowNodeType, Edge>>

interface CanvasFlowProps extends Required<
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
> {
  running: boolean
  onAddNote: ComponentProps<typeof ControlButton>['onClick']
}

/**
 * The flow surface: the one component that renders whenever a node moves. The
 * panels, dialogs and run controllers around it do not read the graph while
 * rendering, so a dragged node costs a render of this component and that node.
 */
export const CanvasFlow = memo(function CanvasFlow({
  running,
  onAddNote,
  ...handlers
}: CanvasFlowProps) {
  const { t } = useTranslation()
  const isDark = useIsDarkTheme()
  const canvasData = useSelectCanvasData()
  const isValidConnection = useValidateConnection()
  const { handleBeforeDelete } = useBeforeDelete()
  const ariaLabelConfig = useMemo(
    () => ({
      'controls.ariaLabel': t('agent.canvas.controls.label'),
      'controls.zoomIn.ariaLabel': t('agent.canvas.controls.zoomIn'),
      'controls.zoomOut.ariaLabel': t('agent.canvas.controls.zoomOut'),
      'controls.fitView.ariaLabel': t('agent.canvas.controls.fitView'),
      'controls.interactive.ariaLabel': t('agent.canvas.controls.interactive'),
    }),
    [t],
  )

  return (
    <ReactFlow
      {...canvasData}
      {...handlers}
      connectionMode={ConnectionMode.Loose}
      fitView
      nodeTypes={nodeTypes}
      edgeTypes={edgeTypes}
      nodeOrigin={nodeOrigin}
      isValidConnection={isValidConnection}
      className="h-full"
      // xyflow 13 infers the scheme from the DOM; pin the app's resolved one.
      forceColorMode={isDark ? 'dark' : 'light'}
      // v13 raises edges of selected nodes by default; keep v12 layering.
      elevateEdgesOnSelect={false}
      defaultEdgeOptions={defaultEdgeOptions}
      deleteKeyCode={deleteKeyCode}
      onBeforeDelete={handleBeforeDelete}
      proOptions={reactFlowProOptions}
      ariaLabelConfig={ariaLabelConfig}
    >
      <AgentBackground />
      {/* The glow is an AI moment: only while a run is in progress. */}
      {running ? (
        <Spotlight className="z-0" opcity={0.7} coverage={70} />
      ) : null}
      <Controls
        position="bottom-center"
        orientation="horizontal"
        className={controlsClassName}
      >
        <TooltipProvider delayDuration={200}>
          <TooltipRoot>
            <TooltipTrigger asChild>
              <ControlButton
                onClick={onAddNote}
                aria-label={t('flow.note', '笔记')}
              >
                <NotebookPen aria-hidden className="fill-none" />
              </ControlButton>
            </TooltipTrigger>
            <TooltipContent>{t('flow.note', '笔记')}</TooltipContent>
          </TooltipRoot>
        </TooltipProvider>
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
