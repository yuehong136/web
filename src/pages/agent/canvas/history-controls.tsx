import { Redo2, Undo2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { isApplePlatform } from '@/lib/commands/keyboard'
import { redo, undo, useHistoryState } from '../history/graph-history'
import { BarButton } from './bar-button'

/** Undo and redo in the canvas controls. Follows the history on its own, so a
 * new step does not render the canvas. */
export function HistoryControls({ locked = false }: { locked?: boolean }) {
  const { t } = useTranslation()
  const canUndo = useHistoryState((state) => state.canUndo)
  const canRedo = useHistoryState((state) => state.canRedo)
  const apple = isApplePlatform()
  return (
    <>
      <BarButton
        data-history-control=""
        icon={Undo2}
        label={t('agent.canvas.controls.undo')}
        keys={apple ? ['⌘', 'Z'] : ['Ctrl', 'Z']}
        aria-keyshortcuts={apple ? 'Meta+Z' : 'Control+Z'}
        disabled={locked || !canUndo}
        onClick={undo}
      />
      <BarButton
        data-history-control=""
        icon={Redo2}
        label={t('agent.canvas.controls.redo')}
        keys={apple ? ['⇧', '⌘', 'Z'] : ['Ctrl', 'Y']}
        aria-keyshortcuts={apple ? 'Meta+Shift+Z' : 'Control+Y Control+Shift+Z'}
        disabled={locked || !canRedo}
        onClick={redo}
      />
    </>
  )
}
