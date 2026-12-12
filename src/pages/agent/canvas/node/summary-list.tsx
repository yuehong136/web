import { useTranslation } from 'react-i18next'
import { useState, type ReactNode } from 'react'
import { ChevronDown, ChevronUp } from 'lucide-react'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import { cn } from '@/lib/utils'

type SummaryListRenderOptions = {
  withDivider: boolean
}

interface SummaryListProps<T> {
  items: T[]
  renderItem: (
    item: T,
    index: number,
    options: SummaryListRenderOptions,
  ) => ReactNode
  empty?: ReactNode
  visibleCount?: number
  className?: string
}

export function SummaryList<T>({
  items,
  renderItem,
  empty,
  visibleCount = 3,
  className,
}: SummaryListProps<T>) {
  const { t } = useTranslation()
  const [isOpen, setIsOpen] = useState(false)
  const visibleItems = items.slice(0, visibleCount)
  const hiddenItems = items.slice(visibleCount)

  if (items.length === 0) {
    return empty ? (
      <div className={cn('px-space-sm pb-space-sm', className)}>{empty}</div>
    ) : null
  }

  return (
    <Collapsible
      open={isOpen}
      onOpenChange={setIsOpen}
      className={cn('px-space-sm pb-space-sm', className)}
    >
      <div className="pt-space-xs">
        {visibleItems.map((item, index) =>
          renderItem(item, index, { withDivider: index > 0 }),
        )}

        {hiddenItems.length > 0 ? (
          <CollapsibleContent className="overflow-hidden data-closed:animate-collapsible-up data-open:animate-collapsible-down">
            {hiddenItems.map((item, index) =>
              renderItem(item, index + visibleItems.length, {
                withDivider: true,
              }),
            )}
          </CollapsibleContent>
        ) : null}

        {hiddenItems.length > 0 ? (
          <div className="border-t border-line-subtle pt-space-sm">
            <CollapsibleTrigger
              onClick={(event) => event.stopPropagation()}
              type="button"
              aria-label={isOpen ? t('common.collapse') : t('common.expand')}
              className={cn(
                'mx-auto flex size-5 cursor-pointer items-center justify-center rounded-radius-full bg-fg-muted text-fg-inverse shadow-elevation-low transition-colors',
                isOpen && 'bg-fg',
              )}
            >
              {isOpen ? (
                <ChevronUp className="size-3.5" />
              ) : (
                <ChevronDown className="size-3.5" />
              )}
            </CollapsibleTrigger>
          </div>
        ) : null}
      </div>
    </Collapsible>
  )
}
