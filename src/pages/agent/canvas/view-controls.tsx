import {
  useOptionsStore,
  useReactFlow,
  useReactFlowStoreApi,
  useViewportStore,
  type Edge,
} from '@xyflow/react'
import {
  LockKeyhole,
  LockKeyholeOpen,
  Map,
  Maximize,
  Minus,
  Plus,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import {
  ActionMenu,
  ActionMenuContent,
  ActionMenuItem,
  ActionMenuSeparator,
  ActionMenuShortcut,
  ActionMenuTrigger,
} from '@/components/ui/action-menu'
import { isApplePlatform } from '@/lib/commands/keyboard'
import { useCanvasLocked } from '../hooks/use-canvas-locked'
import useGraphStore from '../store'
import type { RAGFlowNodeType } from '../types'
import { BarButton } from './bar-button'
import { toggleMiniMap, useViewPreferences } from './view-preferences'
import { fitAll, VIEW_COMMANDS, zoomBy } from './viewport'

/** The zoom, and where to go from there. Follows the zoom on its own: the
 * canvas does not render while it changes. */
function ZoomMenu() {
  const { t } = useTranslation()
  const flow = useReactFlow<RAGFlowNodeType, Edge>()
  const zoom = useViewportStore(
    ({ transform }) => `${Math.round(transform[2] * 100)}%`,
  )
  const nothingSelected = useGraphStore(
    (state) => !state.selectedNodeIds.length,
  )
  const labels = {
    half: '50%',
    full: '100%',
    all: t('agent.canvas.controls.fitView'),
    selection: t('agent.canvas.controls.fitSelection'),
  }
  return (
    <ActionMenu>
      <ActionMenuTrigger
        type="button"
        className="canvas-controls-zoom"
        aria-label={t('agent.canvas.controls.zoom', { zoom })}
      >
        {zoom}
      </ActionMenuTrigger>
      <ActionMenuContent side="top" align="center">
        {VIEW_COMMANDS.map(({ name, digit, run }) => (
          <ViewItem
            key={name}
            apart={name === 'all'}
            disabled={name === 'selection' && nothingSelected}
            label={labels[name]}
            digit={digit}
            onSelect={() => run(flow)}
          />
        ))}
      </ActionMenuContent>
    </ActionMenu>
  )
}

function ViewItem({
  apart,
  disabled,
  label,
  digit,
  onSelect,
}: {
  apart: boolean
  disabled: boolean
  label: string
  digit: number
  onSelect: () => void
}) {
  return (
    <>
      {apart && <ActionMenuSeparator />}
      <ActionMenuItem disabled={disabled} onSelect={onSelect}>
        {label}
        <ActionMenuShortcut>
          {isApplePlatform() ? `⇧${digit}` : `Shift+${digit}`}
        </ActionMenuShortcut>
      </ActionMenuItem>
    </>
  )
}

function Lock() {
  const { t } = useTranslation()
  const { optionsStore } = useReactFlowStoreApi()
  const locked = useCanvasLocked()
  return (
    <BarButton
      className="react-flow__controls-interactive"
      icon={locked ? LockKeyhole : LockKeyholeOpen}
      label={t('agent.canvas.controls.lock')}
      aria-pressed={locked}
      onClick={() =>
        optionsStore.setState({
          nodesDraggable: locked,
          nodesConnectable: locked,
          elementsSelectable: locked,
        })
      }
    />
  )
}

/** The part of the canvas controls that changes how the flow is seen. */
export function ViewControls() {
  const { t } = useTranslation()
  const flow = useReactFlow<RAGFlowNodeType, Edge>()
  const { minZoom, maxZoom } = useOptionsStore((state) => state)
  const isFurthest = useViewportStore(
    ({ transform }) => transform[2] <= minZoom,
  )
  const isClosest = useViewportStore(({ transform }) => transform[2] >= maxZoom)
  const miniMap = useViewPreferences((state) => state.miniMap)
  return (
    <>
      <BarButton
        icon={Minus}
        label={t('agent.canvas.controls.zoomOut')}
        disabled={isFurthest}
        onClick={() => zoomBy(flow, -1)}
      />
      <ZoomMenu />
      <BarButton
        icon={Plus}
        label={t('agent.canvas.controls.zoomIn')}
        disabled={isClosest}
        onClick={() => zoomBy(flow, 1)}
      />
      <BarButton
        className="canvas-controls-fit"
        icon={Maximize}
        label={t('agent.canvas.controls.fitView')}
        keys={[isApplePlatform() ? '⇧' : 'Shift', '1']}
        aria-keyshortcuts="Shift+1"
        onClick={() => fitAll(flow)}
      />
      <span aria-hidden className="canvas-controls-gap" />
      <Lock />
      <BarButton
        className="canvas-controls-map"
        icon={Map}
        label={t('agent.canvas.controls.miniMap')}
        keys={['M']}
        aria-keyshortcuts="M"
        aria-pressed={miniMap}
        onClick={toggleMiniMap}
      />
    </>
  )
}
