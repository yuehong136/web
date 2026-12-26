import { Button, type ButtonProps } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { Copy, Play, Trash2 } from 'lucide-react'
import type { PropsWithChildren } from 'react'
import { memo } from 'react'
import { useTranslation } from 'react-i18next'
import { Operator } from '../../constant'
import { useCanvasLocked } from '../../hooks/use-canvas-locked'
import useGraphStore from '../../store'
import { duplicateCanvasNode, removeCanvasNode } from './node-actions'

interface ToolBarProps extends PropsWithChildren {
  selected?: boolean
  id: string
  label: string
  showRun?: boolean
  showCopy?: boolean
  className?: string
}

function IconWrapper({ className, ...props }: ButtonProps) {
  return (
    <Button
      variant="secondary"
      size="icon-sm"
      className={cn(
        'size-7 bg-surface p-0 text-fg-muted hover:text-fg',
        className,
      )}
      {...props}
    />
  )
}

export const ToolBar = memo(
  ({
    children,
    selected,
    id,
    label,
    showRun,
    showCopy,
    className,
  }: ToolBarProps) => {
    const { t } = useTranslation()
    // Each acts on its own node, so a selection of several shows them on hover.
    const several = useGraphStore((state) => state.selectedNodeIds.length > 1)
    const toolbarVisible = selected && !several
    const locked = useCanvasLocked()

    return (
      <div className={cn('group relative', className)}>
        {children}
        {label !== Operator.Begin && (showRun || !locked) && (
          <div
            data-node-toolbar
            className={cn(
              'absolute -top-10 left-1/2 flex -translate-x-1/2 items-center gap-space-xs rounded-radius-md border border-line bg-surface px-space-xs py-space-xs shadow-elevation-low transition-opacity',
              toolbarVisible
                ? 'pointer-events-auto opacity-100'
                : 'pointer-events-none opacity-0 group-hover:pointer-events-auto group-hover:opacity-100 focus-within:pointer-events-auto focus-within:opacity-100',
            )}
          >
            {showRun && (
              <IconWrapper
                type="button"
                title={t('flow.debugNode', 'Debug node')}
                data-play
              >
                <Play aria-hidden="true" className="size-3.5" />
              </IconWrapper>
            )}
            {showCopy && !locked && (
              <IconWrapper
                type="button"
                data-copy
                onClick={(event) => {
                  event.stopPropagation()
                  duplicateCanvasNode(id)
                }}
                title={t('flow.duplicateNode', 'Duplicate node')}
              >
                <Copy className="size-3.5" />
              </IconWrapper>
            )}
            {!locked && (
              <IconWrapper
                className="hover:text-danger-fg"
                type="button"
                onClick={(event) => {
                  event.stopPropagation()
                  removeCanvasNode(id)
                }}
                title={t('flow.deleteNode', 'Delete node')}
              >
                <Trash2 className="size-3.5" />
              </IconWrapper>
            )}
          </div>
        )}
      </div>
    )
  },
)

ToolBar.displayName = 'ToolBar'
