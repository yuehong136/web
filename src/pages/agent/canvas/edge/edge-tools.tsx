import { EdgeToolbar } from '@xyflow/react'
import { Plus, X } from 'lucide-react'
import type { KeyboardEvent, MouseEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import useGraphStore from '../../store'
import { focusEdge, nodeElement, openNodePicker } from '../canvas-state'

const buttonClass =
  'flex size-6 items-center justify-center rounded-radius-full border bg-raised shadow-elevation-low transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-line-focus motion-reduce:transition-none pointer-coarse:size-9'

/** Insert and delete, in the middle of an edge and the same size at any zoom. */
export function EdgeTools({
  id,
  source,
  x,
  y,
}: {
  id: string
  source: string
  x: number
  y: number
}) {
  const { t } = useTranslation()
  const deleteEdgeById = useGraphStore((state) => state.deleteEdgeById)

  // To React these buttons are inside the edge, which selects itself on a
  // click and on Enter or Space.
  const onKeyDown = (event: KeyboardEvent) => {
    if (['Enter', ' ', 'Escape'].includes(event.key)) event.stopPropagation()
    if (event.key !== 'Tab') return
    const isLast = event.target === event.currentTarget.lastElementChild
    if (event.shiftKey ? isLast : !isLast) return
    // From here the browser goes on to the next edge by itself.
    focusEdge(id)
    if (event.shiftKey) event.preventDefault()
  }

  return (
    <EdgeToolbar
      edgeId={id}
      x={x}
      y={y}
      isVisible
      // Above the lines, which are drawn over the nodes.
      style={{ zIndex: 1002 }}
      className="nodrag nopan flex items-center gap-space-xs transition-opacity motion-reduce:transition-none starting:opacity-0"
      onClick={(event: MouseEvent) => event.stopPropagation()}
      onKeyDown={onKeyDown}
    >
      <Tooltip content={t('agent.canvas.edge.insert')} asChild>
        <button
          type="button"
          aria-label={t('agent.canvas.edge.insert')}
          className={cn(
            buttonClass,
            'border-accent-solid text-accent-fg hover:bg-accent-soft',
          )}
          onClick={(event) =>
            openNodePicker({ kind: 'edge', edgeId: id }, event.currentTarget)
          }
        >
          <Plus aria-hidden className="size-3.5" />
        </button>
      </Tooltip>
      <Tooltip content={t('agent.canvas.deleteEdge')} asChild>
        <button
          type="button"
          aria-label={t('agent.canvas.deleteEdge')}
          className={cn(
            buttonClass,
            'border-danger-line text-danger-fg hover:bg-danger-soft',
          )}
          onClick={(event) => {
            // Pressed with the keyboard: go on from where the edge began.
            if (!event.detail)
              nodeElement(source)?.focus({ preventScroll: true })
            deleteEdgeById(id)
          }}
        >
          <X aria-hidden className="size-3.5" />
        </button>
      </Tooltip>
    </EdgeToolbar>
  )
}
