import { ControlButton } from '@xyflow/react'
import { NotebookPen, SquarePlus } from 'lucide-react'
import type { MouseEventHandler } from 'react'
import { useTranslation } from 'react-i18next'
import { Tooltip } from '@/components/ui/tooltip'
import { useCanvasLocked } from '../hooks/use-canvas-locked'

/** Adds a node or a note from the canvas controls. */
export function AddControls({
  onAddNode,
  onAddNote,
}: Record<'onAddNode' | 'onAddNote', MouseEventHandler<HTMLButtonElement>>) {
  const { t } = useTranslation()
  const locked = useCanvasLocked()
  return (
    <>
      <Tooltip
        content={t('agent.canvas.menu.addNode')}
        shortcut={['N']}
        asChild
      >
        <ControlButton
          onClick={onAddNode}
          disabled={locked}
          aria-label={t('agent.canvas.menu.addNode')}
          aria-keyshortcuts="N"
        >
          <SquarePlus aria-hidden className="fill-none" />
        </ControlButton>
      </Tooltip>
      <Tooltip content={t('agent.canvas.menu.addNote')} asChild>
        <ControlButton
          onClick={onAddNote}
          disabled={locked}
          aria-label={t('agent.canvas.menu.addNote')}
        >
          <NotebookPen aria-hidden className="fill-none" />
        </ControlButton>
      </Tooltip>
    </>
  )
}
