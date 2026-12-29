import { datasetSelectionId } from '@/lib/knowledge/dataset-id'
import type { FC } from 'react'
import { useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CheckIcon } from 'lucide-react'
import { Command } from '@/components/ui/command'
import {
  MultiValueTrigger,
  type PickerControlProps,
} from '@/components/ui/multi-value-trigger'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent } from '@/components/ui/popover'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import { cn } from '@/lib/utils'
import { useKnowledgeSelector } from '@/hooks/use-knowledge-selector'
import type { KnowledgeBase } from '@/types/api'
import { EmbeddingModelLabel, KnowledgeAvatar } from './knowledge-identity'

interface KnowledgeBaseSelectorProps extends PickerControlProps {
  selectedIds: string[]
  onChange: (ids: string[]) => void
  knowledgeBases: KnowledgeBase[]
  extraKnowledgeBases?: KnowledgeBase[]
  onLoadMore?: (
    search?: string,
    page?: number,
  ) => Promise<{ kbs: KnowledgeBase[]; total: number }>
  /** Offer only this parser's knowledge bases, such as tag sets. */
  parserId?: string
  placeholder?: string
  searchPlaceholder?: string
  emptyText?: string
  showLabel?: boolean
  label?: string
  tooltip?: string
}

const EMPTY_KNOWLEDGE_BASES: KnowledgeBase[] = []

// The command option owns disabled styling. Fading the label a second
// time would hide the model name that explains an unavailable choice.
const KnowledgeBaseOptionLabel: FC<{
  kb: KnowledgeBase
  isSelected: boolean
}> = ({ kb, isSelected }) => (
  <div className="flex w-full min-w-0 items-center gap-2 py-1">
    <div
      className={cn(
        'flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border',
        isSelected ? 'border-action-bg bg-action-bg' : 'border-line opacity-50',
      )}
    >
      {isSelected && <CheckIcon className="h-3 w-3 text-action-fg" />}
    </div>

    <KnowledgeAvatar knowledgeBase={kb} size="xs" />

    <span className="flex-1 truncate text-sm">{kb.name}</span>

    {kb.nickname && (
      <div
        className="max-w-1/4 shrink truncate rounded-md border border-line-subtle bg-sunken px-2 py-0.5 text-xs text-fg-muted"
        title={kb.nickname}
      >
        {kb.nickname}
      </div>
    )}

    {kb.embd_id && (
      <div className="flex max-w-[38%] shrink items-center rounded-radius-md border border-line-subtle bg-sunken px-space-sm py-space-2xs">
        <EmbeddingModelLabel modelId={kb.embd_id} className="text-fg-muted" />
      </div>
    )}
  </div>
)

export const KnowledgeBaseSelector: FC<KnowledgeBaseSelectorProps> = ({
  selectedIds: savedIds,
  onChange,
  knowledgeBases,
  extraKnowledgeBases = EMPTY_KNOWLEDGE_BASES,
  onLoadMore,
  parserId,
  placeholder,
  searchPlaceholder,
  emptyText,
  disabled = false,
  className,
  showLabel = true,
  label,
  tooltip,
  ...control
}) => {
  const { t } = useTranslation()
  const selectedIds = useMemo(
    () => [...new Set(savedIds.map(datasetSelectionId))],
    [savedIds],
  )
  const [open, setOpen] = useState(false)
  const {
    prepare,
    searchValue,
    setSearchValue,
    selectedKbs,
    isResolving,
    selectionFailed,
    retrySelection,
    displayKbs,
    isDisabled,
    isSearching,
    isError,
    retry,
    hasNextPage,
    isLoadingMore,
    loadMoreFailed,
    loadMore,
  } = useKnowledgeSelector({
    selectedIds,
    initial: knowledgeBases,
    extra: extraKnowledgeBases,
    open,
    load: onLoadMore,
    parserId,
  })

  const handleSelect = useCallback(
    (kb: KnowledgeBase) => {
      if (isDisabled(kb)) return
      onChange(
        selectedIds.includes(kb.id)
          ? selectedIds.filter((id) => id !== kb.id)
          : [...selectedIds, kb.id],
      )
    },
    [onChange, selectedIds, isDisabled],
  )

  const handleRemove = useCallback(
    (kbId: string) => {
      onChange(selectedIds.filter((id) => id !== kbId))
    },
    [onChange, selectedIds],
  )

  const handleClear = useCallback(() => {
    onChange([])
  }, [onChange])

  const placeholderText =
    placeholder ?? t('knowledge.shared.knowledgeBaseSelector.placeholder')
  const labelText = label ?? t('knowledge.shared.knowledgeBaseSelector.label')

  return (
    <div
      className={cn('space-y-2', className)}
      onPointerEnter={disabled ? undefined : prepare}
      onFocus={disabled ? undefined : prepare}
    >
      {showLabel && (
        <div className="flex items-center">
          <span className="block text-xs font-medium text-fg" title={tooltip}>
            {labelText}
          </span>
        </div>
      )}

      <Popover
        open={open && !disabled}
        onOpenChange={(nextOpen) => {
          setOpen(nextOpen)
          if (nextOpen) setSearchValue('')
        }}
      >
        <MultiValueTrigger
          aria-label={showLabel ? labelText : undefined}
          {...control}
          disabled={disabled}
          selections={selectedIds.map((id, index) => {
            const kb = selectedKbs[index]
            const resolving = isResolving(index)
            return {
              value: id,
              label:
                kb?.name ||
                (resolving
                  ? t('common.loading')
                  : t('knowledge.list.errorTitle')),
              badge: {
                tone: !kb && !resolving ? 'warning' : 'info',
                className: 'max-w-[min(100%,15rem)]',
              },
              content: kb ? (
                <>
                  <KnowledgeAvatar knowledgeBase={kb} size="2xs" />
                  <span className="min-w-0 truncate">{kb.name || id}</span>
                  {kb.nickname && (
                    <span className="max-w-20 truncate text-fg-muted">
                      · {kb.nickname}
                    </span>
                  )}
                </>
              ) : resolving ? (
                <Skeleton className="w-20" />
              ) : undefined,
            }
          })}
          onRemove={handleRemove}
          onClear={handleClear}
          placeholder={placeholderText}
        />
        <PopoverContent
          aria-label={labelText}
          className="flex w-[max(var(--anchor-width),24rem)] flex-col overflow-hidden p-0"
          align="start"
        >
          <Command
            groups={[
              {
                id: 'knowledge',
                items: isError
                  ? []
                  : displayKbs.map((kb) => ({
                      kb,
                      value: kb.id,
                      disabled: isDisabled(kb),
                    })),
              },
            ]}
            input={{
              placeholder:
                searchPlaceholder ??
                t('knowledge.shared.knowledgeBaseSelector.searchPlaceholder'),
            }}
            actions={
              isSearching && displayKbs.length > 0 ? (
                <Spinner size="sm" />
              ) : null
            }
            onReachEnd={
              open && hasNextPage && !isLoadingMore && !loadMoreFailed
                ? loadMore
                : undefined
            }
            searchValue={searchValue}
            onSearchChange={setSearchValue}
            multiple
            isSelected={(item) => selectedIds.includes(item.value)}
            onSelect={(item) => handleSelect(item.kb)}
            empty={
              isError ? (
                <Button type="button" variant="ghost" onClick={retry}>
                  {t('common.retry')}
                </Button>
              ) : isSearching ? (
                t('knowledge.shared.knowledgeBaseSelector.searching')
              ) : searchValue.trim() ? (
                t('knowledge.shared.knowledgeBaseSelector.noResults')
              ) : (
                (emptyText ?? t('knowledge.shared.knowledgeBaseSelector.empty'))
              )
            }
            footer={
              <div className="flex shrink-0 flex-wrap items-center gap-space-xs border-t border-line-subtle p-space-xs">
                {hasNextPage && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    // Disabling it would drop the focus that pressed it.
                    aria-busy={isLoadingMore || undefined}
                    onClick={loadMore}
                  >
                    {isLoadingMore ? <Spinner size="sm" /> : null}
                    {loadMoreFailed && !isLoadingMore
                      ? t('common.retry')
                      : t('common.more')}
                  </Button>
                )}
                {selectionFailed && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={retrySelection}
                  >
                    {t('knowledge.list.errorTitle')} · {t('common.retry')}
                  </Button>
                )}
                {selectedIds.length > 0 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={handleClear}
                  >
                    {t('knowledge.shared.knowledgeBaseSelector.clear')}
                  </Button>
                )}
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="ml-auto"
                  onClick={() => setOpen(false)}
                >
                  {t('knowledge.shared.knowledgeBaseSelector.close')}
                </Button>
              </div>
            }
          >
            {({ kb }) => (
              <KnowledgeBaseOptionLabel
                kb={kb}
                isSelected={selectedIds.includes(kb.id)}
              />
            )}
          </Command>
        </PopoverContent>
      </Popover>
    </div>
  )
}
