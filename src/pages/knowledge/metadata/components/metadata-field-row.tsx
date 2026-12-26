import type { MetadataValueType } from '@/types/api'
import { useState, type FC } from 'react'
import { useTranslation } from 'react-i18next'
import { Settings, Trash2, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import {
  TooltipRoot as Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { MetadataValueTag } from './metadata-value-tag'

interface MetadataFieldRowProps {
  field: string
  valueType?: MetadataValueType
  description?: string
  values: Array<{ value: string; count?: number }>
  maxDisplayValues?: number
  showDescription?: boolean
  allowRemoveValue?: boolean
  onRemoveValue?: (value: string) => void
  onEdit?: () => void
  onDelete?: () => void
  disabled?: boolean
  className?: string
}

export const MetadataFieldRow: FC<MetadataFieldRowProps> = ({
  field,
  valueType,
  description,
  values,
  maxDisplayValues = 3,
  showDescription = false,
  allowRemoveValue = false,
  onRemoveValue,
  onEdit,
  onDelete,
  disabled = false,
  className,
}) => {
  const { t } = useTranslation()
  const [expanded, setExpanded] = useState(false)
  const displayValues = expanded ? values : values.slice(0, maxDisplayValues)
  const remainingCount = Math.max(0, values.length - maxDisplayValues)

  return (
    <div
      className={cn(
        'group flex items-center',
        'border-b border-line/60 last:border-b-0',
        'bg-surface hover:bg-sunken/40',
        'transition-all duration-(--motion-panel) ease-out',
        disabled && 'opacity-60',
        className,
      )}
    >
      <div className="w-[140px] shrink-0 px-4 py-3">
        <TooltipProvider delayDuration={400}>
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="block cursor-default truncate text-sm font-medium text-accent-fg">
                {field}
              </span>
            </TooltipTrigger>
            {field.length > 16 && (
              <TooltipContent side="top" className="text-xs">
                {field}
              </TooltipContent>
            )}
          </Tooltip>
        </TooltipProvider>
        {valueType && (
          <div className="text-xs break-words text-fg-muted">
            <span className="sr-only">
              {t('knowledge.metadata.editor.valueType')}{' '}
            </span>
            {t(`knowledge.metadata.editor.types.${valueType}`)}
          </div>
        )}
      </div>

      {showDescription && (
        <div className="w-[160px] shrink-0 px-4 py-3">
          <TooltipProvider delayDuration={400}>
            <Tooltip>
              <TooltipTrigger asChild>
                <span className="block cursor-default truncate text-sm text-fg-muted">
                  {description || '-'}
                </span>
              </TooltipTrigger>
              {description && description.length > 18 && (
                <TooltipContent side="top" className="max-w-[240px] text-xs">
                  {description}
                </TooltipContent>
              )}
            </Tooltip>
          </TooltipProvider>
        </div>
      )}

      <div className="min-w-0 flex-1 px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {displayValues.length > 0 ? (
            <>
              {displayValues.map(({ value, count }) => (
                <MetadataValueTag
                  key={value}
                  value={value}
                  count={count}
                  removable={allowRemoveValue}
                  onRemove={() => onRemoveValue?.(value)}
                  disabled={disabled}
                  variant="outline"
                />
              ))}
              {remainingCount > 0 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-expanded={expanded}
                  aria-label={
                    expanded
                      ? t('common.collapse')
                      : t('knowledge.metadata.editor.moreValues', {
                          count: remainingCount,
                        })
                  }
                  onClick={() => setExpanded((current) => !current)}
                >
                  {expanded ? t('common.collapse') : `+${remainingCount}`}
                </Button>
              )}
            </>
          ) : (
            <span className="text-sm text-fg-subtle">-</span>
          )}
        </div>
      </div>

      <div className="flex w-[88px] shrink-0 items-center justify-end gap-0.5 px-2 py-3">
        <div
          className={cn(
            'flex items-center gap-0.5',
            'opacity-0 group-hover:opacity-100',
            'transition-all duration-(--motion-panel)',
          )}
        >
          {onEdit && (
            <TooltipProvider delayDuration={500}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`${t('knowledge.metadata.editor.edit')} ${field}`}
                    onClick={onEdit}
                    disabled={disabled}
                    className={cn(
                      'h-7 w-7 p-0',
                      'hover:bg-accent-solid/10 hover:text-accent-fg',
                      'transition-colors duration-(--motion-fast)',
                    )}
                  >
                    <Settings className="h-4 w-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="top" className="text-xs">
                  {t('knowledge.metadata.editor.edit')}
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          )}
          {onDelete && (
            <TooltipProvider delayDuration={500}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`${t('knowledge.metadata.editor.delete')} ${field}`}
                    onClick={onDelete}
                    disabled={disabled}
                    className={cn(
                      'h-7 w-7 p-0',
                      'hover:bg-danger-soft hover:text-danger-fg',
                      'transition-colors duration-(--motion-fast)',
                    )}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="top" className="text-xs">
                  {t('knowledge.metadata.editor.delete')}
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          )}
        </div>
        {onEdit && (
          <ChevronRight
            className={cn(
              'h-4 w-4 text-fg-subtle',
              'opacity-0 group-hover:opacity-60',
              'transition-opacity duration-(--motion-panel)',
              'ml-1',
            )}
          />
        )}
      </div>
    </div>
  )
}
