import { useEffect, useRef, type RefObject } from 'react'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from '@/components/ui/sheet'
import { cn } from '@/lib/utils'
import { useTranslation } from 'react-i18next'
import { nodeElement } from '../../canvas/canvas-state'
import useGraphStore from '../../store'
import type { RAGFlowNodeType } from '../../types'
import './form-sheet.css'
import { useResolvedFormSheetContext } from './hooks'
import type { FormSheetProps } from './types'
import { FormRenderer } from './components/form-renderer'
import { LastRun } from './components/last-run'
import { OperatorDescription } from './components/operator-description'
import { OperatorHeader } from './components/operator-header'
import { ResizeHandle } from './components/resize-handle'

export type { FormSheetProps } from './types'

/** Undoing from the canvas controls or from a notice keeps the form open to
 * show the result. */
function isHistoryControl(event: Event) {
  // Pressing the button, or the focus arriving on it. Escape still closes.
  if (event instanceof KeyboardEvent) return false
  const next = event instanceof FocusEvent ? event.relatedTarget : event.target
  return (
    next instanceof Element &&
    !!next.closest('[data-history-control], [data-slot="toast-layer"]')
  )
}

/**
 * The configuration of the open node. Docked in a column of the editor it
 * stays open while one works on the canvas; as a sheet, a press outside
 * closes it. Escape and the way the focus returns are the same for both.
 */
export function FormSheet({
  open,
  node,
  onClose,
  canvasId,
  dock,
  width,
  opening,
}: FormSheetProps) {
  const popup = useRef<HTMLDivElement>(null)
  const toolId = useGraphStore((state) => state.clickedToolId)

  if (!node) {
    return null
  }

  return (
    <Sheet
      open={open}
      onOpenChange={(nextOpen, details) => {
        if (nextOpen) return
        if (isHistoryControl(details.event)) details.cancel()
        else onClose()
      }}
      modal={false}
      disablePointerDismissal={!!dock}
    >
      <SheetContent
        ref={popup}
        container={dock?.element}
        initialFocus={dock ? false : undefined}
        // The form may have moved on to another node since it opened. The focus
        // stays where it is when it was elsewhere already.
        finalFocus={() =>
          !!document.activeElement?.closest('[data-node-form]') &&
          (nodeElement(node.id) ?? true)
        }
        showOverlay={false}
        showCloseButton={false}
        data-node-form=""
        className={cn(
          'flex max-w-full flex-col gap-0 overflow-hidden p-0 outline-hidden',
          dock
            ? 'absolute w-full shadow-none sm:max-w-full'
            : 'top-(--editor-top) h-auto w-[500px] sm:w-[600px] sm:max-w-[600px]',
          width && 'top-0',
        )}
        style={width ? { width } : undefined}
      >
        <NodeConfiguration
          // A form copies the node when it mounts, so each node, and each
          // tool of an agent, gets a form of its own.
          key={`${node.id}/${toolId ?? ''}`}
          node={node}
          canvasId={canvasId}
          onClose={onClose}
          popup={popup}
          opening={dock && opening}
        />
        {dock && <ResizeHandle width={dock.width} max={dock.max} />}
      </SheetContent>
    </Sheet>
  )
}

function NodeConfiguration({
  node,
  canvasId,
  onClose,
  popup,
  opening,
}: Pick<FormSheetProps, 'canvasId' | 'onClose' | 'opening'> & {
  node: RAGFlowNodeType
  popup: RefObject<HTMLElement | null>
}) {
  const { t } = useTranslation()
  const context = useResolvedFormSheetContext(node)
  useEffect(() => {
    if (opening?.focus) popup.current?.focus({ preventScroll: true })
  }, [opening, popup])

  return (
    <div className="flex min-h-0 flex-1 animate-in flex-col duration-(--motion-fast) fade-in-0">
      <SheetTitle className="sr-only">
        {node.data?.name ||
          node.data?.label ||
          t('flow.nodeConfig', 'Node configuration')}
      </SheetTitle>
      <SheetDescription className="sr-only">
        {context.description ||
          t(
            'flow.editNodeConfigDescription',
            'Edit the current node configuration.',
          )}
      </SheetDescription>

      <section className="border-b border-line px-space-md py-space-sm">
        <OperatorHeader
          node={node}
          titleEditable={context.titleEditable}
          iconKey={context.iconKey}
          debugEnabled={context.debugEnabled}
          canvasId={canvasId}
          onClose={onClose}
        />
        <div className="mt-space-sm">
          <OperatorDescription description={context.description} />
        </div>
      </section>

      <section className="min-h-0 flex-1 overflow-auto">
        <LastRun nodeId={node.id} />
        <FormRenderer
          node={node}
          rendererKey={context.rendererKey}
          operatorType={context.operatorType}
        />
      </section>
    </div>
  )
}
