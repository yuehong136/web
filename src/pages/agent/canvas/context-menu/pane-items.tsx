import type { XYPosition } from '@xyflow/react'
import {
  ClipboardPaste,
  Maximize,
  NotebookPen,
  SquareDashedMousePointer,
  SquarePlus,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ActionMenuShortcut } from '@/components/ui/action-menu'
import {
  ContextMenuItem,
  ContextMenuSeparator,
} from '@/components/ui/context-menu'
import { isApplePlatform } from '@/lib/commands/keyboard'
import { canPaste, selectAllNodes } from '../clipboard'

/** Handled by useCanvasShortcuts, like the other keys shown here. */
const ADD_NODE_KEY = 'N'

export interface PaneActions {
  /** Nothing can be selected or added while the canvas is locked. */
  locked: boolean
  onAddNode: (point: XYPosition) => void
  onAddNote: (point: XYPosition) => void
  onPaste: (point: XYPosition) => void
  onFitView: () => void
}

/** The menu of the empty canvas. What it adds lands where it was opened. */
export function PaneItems({
  point,
  locked,
  onAddNode,
  onAddNote,
  onPaste,
  onFitView,
}: PaneActions & { point: XYPosition }) {
  const { t } = useTranslation()
  const keys = (letter: string) =>
    isApplePlatform() ? `⌘${letter}` : `Ctrl+${letter}`
  return (
    <>
      <ContextMenuItem disabled={locked} onSelect={() => onAddNode(point)}>
        <SquarePlus aria-hidden className="size-icon-sm" />
        {t('agent.canvas.menu.addNode')}
        <ActionMenuShortcut>{ADD_NODE_KEY}</ActionMenuShortcut>
      </ContextMenuItem>
      <ContextMenuItem disabled={locked} onSelect={() => onAddNote(point)}>
        <NotebookPen aria-hidden className="size-icon-sm" />
        {t('agent.canvas.menu.addNote')}
      </ContextMenuItem>
      <ContextMenuSeparator />
      <ContextMenuItem
        disabled={locked || !canPaste()}
        onSelect={() => onPaste(point)}
      >
        <ClipboardPaste aria-hidden className="size-icon-sm" />
        {t('agent.canvas.menu.paste')}
        <ActionMenuShortcut>{keys('V')}</ActionMenuShortcut>
      </ContextMenuItem>
      <ContextMenuItem disabled={locked} onSelect={selectAllNodes}>
        <SquareDashedMousePointer aria-hidden className="size-icon-sm" />
        {t('agent.canvas.menu.selectAll')}
        <ActionMenuShortcut>{keys('A')}</ActionMenuShortcut>
      </ContextMenuItem>
      <ContextMenuSeparator />
      <ContextMenuItem onSelect={onFitView}>
        <Maximize aria-hidden className="size-icon-sm" />
        {t('agent.canvas.controls.fitView')}
        <ActionMenuShortcut>
          {isApplePlatform() ? '⇧1' : 'Shift+1'}
        </ActionMenuShortcut>
      </ContextMenuItem>
    </>
  )
}
