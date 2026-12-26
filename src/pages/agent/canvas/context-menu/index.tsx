import type { XYPosition } from '@xyflow/react'
import { Copy, Play, Trash2 } from 'lucide-react'
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactElement,
} from 'react'
import { useTranslation } from 'react-i18next'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@/components/ui/context-menu'
import useGraphStore from '../../store'
import { duplicateCanvasNode, removeCanvasNode } from '../node/node-actions'
import { PaneItems, type PaneActions } from './pane-items'

/** Reuse the actions exposed by this node. Entry nodes and implicit loop
 * children have no toolbar, and editing text keeps the browser's own menu.
 * The empty canvas, which has no id, has a menu of its own. */
function findTarget(target: EventTarget | null) {
  if (
    !(target instanceof Element) ||
    target.closest(
      'input, textarea, [contenteditable], a, button, .react-flow__handle',
    )
  )
    return null
  if (target instanceof HTMLElement && target.matches('.react-flow__pane'))
    return { element: target, id: '', copy: false, debug: false }
  const element = target.closest<HTMLElement>('.react-flow__node[data-id]')
  const id = element?.dataset.id
  const toolbar = element?.querySelector('[data-node-toolbar]')
  if (!element || !id || !toolbar) return null
  return {
    element,
    id,
    copy: !!toolbar.querySelector('[data-copy]'),
    debug: !!toolbar.querySelector('[data-play]'),
  }
}

type MenuTarget = NonNullable<ReturnType<typeof findTarget>> & {
  anchor?: HTMLElement | { getBoundingClientRect: () => DOMRect }
  point?: XYPosition
}

/** A single trigger on the flow surface handles right click and long press.
 * Keyboard invocation anchors to the focused node, even on a panned canvas. */
export function CanvasContextMenu({
  children,
  onDebug,
  onAddNode,
  onAddNote,
  ...pane
}: {
  children: ReactElement
  onDebug: (nodeId: string) => void
} & PaneActions) {
  const { t } = useTranslation()
  const [target, setTarget] = useState<MenuTarget | null>(null)
  // Where the focus returns to; false when the action takes it elsewhere.
  const origin = useRef<HTMLElement | false | null>(null)
  const node = useGraphStore((state) => target && state.getNode(target.id))
  const point = target?.point
  // React Flow consumes bubbling touch events for node dragging. Observe
  // the gesture during capture, without blocking drags or pinch-to-zoom.
  const hold = useRef<{ timer: number; x: number; y: number } | null>(null)
  const cancelHold = useCallback(() => {
    if (hold.current) window.clearTimeout(hold.current.timer)
    hold.current = null
  }, [])
  useEffect(() => cancelHold, [cancelHold])
  const open = (next: MenuTarget) => {
    origin.current = next.element
    setTarget(next)
  }
  return (
    <ContextMenu
      open={Boolean(node || point)}
      onOpenChange={(next, details) => {
        if (!next) return setTarget(null)
        const { event } = details
        const action = findTarget(event.target)
        if (!action) return details.cancel()
        open(
          !action.id && event instanceof MouseEvent
            ? { ...action, point: { x: event.clientX, y: event.clientY } }
            : action,
        )
      }}
    >
      {/* Keep React Flow's stable store callbacks intact. Composing the trigger
          onto React Flow would wrap onSelectionChange on each render, which
          re-subscribes to the graph and writes another selection. */}
      <ContextMenuTrigger
        className="h-full w-full"
        onContextMenu={(event) => {
          cancelHold()
          if (!findTarget(event.target)) {
            event.preventBaseUIHandler()
            event.stopPropagation()
          }
        }}
        onTouchStart={(event) => event.preventBaseUIHandler()}
        onTouchStartCapture={(event) => {
          cancelHold()
          if (event.touches.length !== 1) return
          const action = findTarget(event.target)
          if (!action) return
          const { clientX: x, clientY: y } = event.touches[0]
          const timer = window.setTimeout(() => {
            hold.current = null
            if (!action.element.isConnected) return
            open({
              ...action,
              ...(!action.id && { point: { x, y } }),
              anchor: {
                getBoundingClientRect: () => new DOMRect(x, y, 10, 10),
              },
            })
          }, 500)
          hold.current = { timer, x, y }
        }}
        onTouchMoveCapture={(event) => {
          const start = hold.current
          if (!start) return
          const touch = event.touches[0]
          if (
            event.touches.length !== 1 ||
            Math.hypot(touch.clientX - start.x, touch.clientY - start.y) > 10
          )
            cancelHold()
        }}
        onTouchEndCapture={cancelHold}
        onTouchCancelCapture={cancelHold}
        onClickCapture={(event) => {
          if (target?.anchor && target.element.contains(event.target as Node)) {
            event.preventDefault()
            event.stopPropagation()
          }
        }}
        onKeyDown={(event) => {
          if (
            event.key !== 'ContextMenu' &&
            !(event.key === 'F10' && event.shiftKey)
          )
            return
          const action = findTarget(event.target)
          if (!action?.id) return
          event.preventDefault()
          open({ ...action, anchor: action.element })
        }}
      >
        {children}
      </ContextMenuTrigger>
      <ContextMenuContent
        aria-label={point ? t('agent.canvas.menu.label') : node?.data.name}
        anchor={target?.anchor}
        finalFocus={() => origin.current}
      >
        {point && (
          <PaneItems
            {...pane}
            point={point}
            onAddNode={(at) => {
              origin.current = false
              onAddNode(at)
            }}
            onAddNote={(at) => {
              origin.current = false
              onAddNote(at)
            }}
          />
        )}
        {target && node && (
          <>
            <ContextMenuLabel className="max-w-64 truncate">
              {node.data.name}
            </ContextMenuLabel>
            {target.copy && (
              <ContextMenuItem onSelect={() => duplicateCanvasNode(target.id)}>
                <Copy aria-hidden className="size-icon-sm" />
                {t('flow.duplicateNode')}
              </ContextMenuItem>
            )}
            {target.debug && (
              <ContextMenuItem
                onSelect={() => {
                  origin.current = null
                  onDebug(target.id)
                }}
              >
                <Play aria-hidden className="size-icon-sm" />
                {t('flow.debugNode')}
              </ContextMenuItem>
            )}
            {!pane.locked && (
              <>
                {(target.debug || target.copy) && <ContextMenuSeparator />}
                <ContextMenuItem
                  danger
                  disabled={node.deletable === false}
                  onSelect={() => removeCanvasNode(target.id)}
                >
                  <Trash2 aria-hidden className="size-icon-sm" />
                  {t('flow.deleteNode')}
                </ContextMenuItem>
              </>
            )}
          </>
        )}
      </ContextMenuContent>
    </ContextMenu>
  )
}
