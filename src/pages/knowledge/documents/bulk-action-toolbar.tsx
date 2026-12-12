/**
 * Document bulk actions on the shared floating BulkActionBar: enable,
 * disable, parse, stop and (last) delete.
 */

import { Fragment, type FC } from 'react'
import { useTranslation } from 'react-i18next'
import {
  CheckCircle,
  ChevronDown,
  Play,
  Square,
  Trash2,
  XCircle,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  ActionMenu,
  ActionMenuTrigger,
  ActionMenuContent,
  ActionMenuItem,
  ActionMenuSeparator,
} from '@/components/ui/action-menu'
import { BulkActionBar } from '@/components/patterns'

interface BulkActionToolbarProps {
  selectedCount: number
  onEnable: () => void
  onDisable: () => void
  onStartParse: () => void
  onStopParse: () => void
  onDelete: () => void
  onClearSelection: () => void
  isLoading?: boolean
}

export const BulkActionToolbar: FC<BulkActionToolbarProps> = ({
  selectedCount,
  onEnable,
  onDisable,
  onStartParse,
  onStopParse,
  onDelete,
  onClearSelection,
  isLoading = false,
}) => {
  const { t } = useTranslation()
  const actions = [
    { key: 'startParse', icon: Play, onClick: onStartParse },
    { key: 'stopTask', icon: Square, onClick: onStopParse },
    { key: 'enable', icon: CheckCircle, onClick: onEnable },
    { key: 'disable', icon: XCircle, onClick: onDisable },
    { key: 'delete', icon: Trash2, onClick: onDelete },
  ] as const

  return (
    <BulkActionBar
      count={selectedCount}
      onClear={onClearSelection}
      className="bottom-[calc(var(--control-height)+var(--space-md))] w-max"
      label={
        <>
          <span className="max-md:hidden">
            {t('knowledge.documents.bulkActions.selected', {
              count: selectedCount,
            })}
          </span>
          <span className="md:hidden">
            {t('common.patterns.bulk.selected', { count: selectedCount })}
          </span>
        </>
      }
    >
      <div className="hidden flex-wrap items-center gap-space-2xs md:flex">
        {actions.map(({ key, icon: Icon, onClick }) => (
          <Button
            key={key}
            type="button"
            variant="ghost"
            size="sm"
            className={key === 'delete' ? 'text-danger-fg' : undefined}
            onClick={onClick}
            disabled={isLoading}
          >
            <Icon className="size-icon-sm" aria-hidden />
            {t(`knowledge.documents.bulkActions.${key}`)}
          </Button>
        ))}
      </div>
      <ActionMenu>
        <ActionMenuTrigger asChild>
          <Button
            className="md:hidden"
            type="button"
            variant="ghost"
            size="sm"
            disabled={isLoading}
          >
            {t('common.patterns.table.actions')}
            <ChevronDown aria-hidden />
          </Button>
        </ActionMenuTrigger>
        <ActionMenuContent align="end" side="top">
          {actions.map(({ key, icon: Icon, onClick }) => (
            <Fragment key={key}>
              {key === 'delete' && <ActionMenuSeparator />}
              <ActionMenuItem
                onSelect={onClick}
                disabled={isLoading}
                danger={key === 'delete'}
              >
                <Icon className="size-icon-sm" aria-hidden />
                {t(`knowledge.documents.bulkActions.${key}`)}
              </ActionMenuItem>
            </Fragment>
          ))}
        </ActionMenuContent>
      </ActionMenu>
    </BulkActionBar>
  )
}
