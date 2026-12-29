import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { ArrowLeft, LockKeyhole, Play } from 'lucide-react'
import { ConnectionMode, Controls, ReactFlow } from '@xyflow/react'
import { AgentBackground } from '@/components/canvas/background'
import { usePageEntityTitle } from '@/components/layout/route-document'
import { WorkbenchBar } from '@/components/layout/workbench-header'
import { StudioPageTemplate } from '@/components/page-templates'
import { Button } from '@/components/ui/button'
import { isPipelineFlow, resolveLocalizedText } from '@/lib/agent'
import { useIsDarkTheme } from '@/themes'
import { edgeTypes, nodeTypes } from '../canvas/node-types'
import { FIT_VIEW, MIN_ZOOM, NODE_ORIGIN } from '../canvas/viewport'
import useGraphStore from '../store'
import type { IFlow } from '../types'

/** Readers can inspect the graph. Runs use the separate published session. */
export function SharedAgentCanvas({ flow }: { flow: IFlow }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const title = resolveLocalizedText(flow.title, t('agent.unnamedAsset'))
  usePageEntityTitle(title)
  const dark = useIsDarkTheme()
  const graphNodes = useGraphStore((state) => state.nodes)
  const graphEdges = useGraphStore((state) => state.edges)
  // Per-node flags from the saved graph take precedence over the canvas defaults.
  const nodes = useMemo(
    () =>
      graphNodes.map((node) => ({
        ...node,
        draggable: false,
        selectable: false,
        connectable: false,
        deletable: false,
        selected: false,
      })),
    [graphNodes],
  )
  const edges = useMemo(
    () =>
      graphEdges.map((edge) => ({
        ...edge,
        selectable: false,
        deletable: false,
        reconnectable: false,
        selected: false,
      })),
    [graphEdges],
  )
  return (
    <StudioPageTemplate
      toolbar={
        <WorkbenchBar className="gap-space-sm">
          <Button
            variant="ghost"
            size="icon"
            aria-label={t('agent.editor.backToList')}
            onClick={() => navigate('/agents')}
          >
            <ArrowLeft className="size-icon-md" />
          </Button>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-base font-semibold text-fg">
              {title}
            </h1>
            <p className="flex items-center gap-space-xs text-xs text-fg-muted">
              <LockKeyhole aria-hidden className="size-icon-xs" />
              {t('chat.aiWorkspace.readOnly')}
            </p>
          </div>
          {!isPipelineFlow(flow) && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => navigate(`/agent/${flow.id}/explore`)}
            >
              <Play aria-hidden className="size-icon-sm" />
              {t('agent.runtime.viewInExplore')}
            </Button>
          )}
        </WorkbenchBar>
      }
    >
      {/* Editor locks retain node debug actions. This view only runs the published agent. */}
      <ReactFlow
        className="[&_[data-node-toolbar]]:hidden"
        nodes={nodes}
        edges={edges}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={false}
        edgesReconnectable={false}
        deleteKeyCode={null}
        fitView
        fitViewOptions={FIT_VIEW}
        minZoom={MIN_ZOOM}
        nodeOrigin={NODE_ORIGIN}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        connectionMode={ConnectionMode.Loose}
        proOptions={{ hideAttribution: true }}
        forceColorMode={dark ? 'dark' : 'light'}
        ariaLabelConfig={{
          'controls.ariaLabel': t('agent.canvas.controls.label'),
          'controls.zoomIn.ariaLabel': t('agent.canvas.controls.zoomIn'),
          'controls.zoomOut.ariaLabel': t('agent.canvas.controls.zoomOut'),
          'controls.fitView.ariaLabel': t('agent.canvas.controls.fitView'),
        }}
      >
        <AgentBackground />
        <Controls
          showInteractive={false}
          orientation="horizontal"
          position="bottom-center"
        />
      </ReactFlow>
    </StudioPageTemplate>
  )
}
