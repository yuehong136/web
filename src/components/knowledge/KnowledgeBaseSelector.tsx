import type { FC } from 'react'
import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CheckIcon } from 'lucide-react'
import { Command } from '@/components/ui/command'
import {
  MultiValueTrigger,
  type PickerControlProps,
} from '@/components/ui/multi-value-trigger'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent } from '@/components/ui/popover'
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
  placeholder?: string
  showLabel?: boolean
  label?: string
  tooltip?: string
}

const EMPTY_KNOWLEDGE_BASES: KnowledgeBase[] = []

const KnowledgeBaseOptionLabel: FC<{
  kb: KnowledgeBase
  isSelected: boolean
  isDisabled?: boolean
}> = ({ kb, isSelected, isDisabled }) => (
  <div
    className={cn(
      'flex w-full min-w-0 items-center gap-2 py-1',
      isDisabled && 'opacity-50',
    )}
  >
    <div
      className={cn(
        'flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border',
        isSelected ? 'border-action-bg bg-action-bg' : 'border-line opacity-50',
        isDisabled && 'cursor-not-allowed',
      )}
    >
      {isSelected && <CheckIcon className="h-3 w-3 text-action-fg" />}
    </div>

    <KnowledgeAvatar knowledgeBase={kb} size="xs" />

    <span
      className={cn(
        'flex-1 truncate text-sm',
        isDisabled && 'text-fg-disabled',
      )}
    >
      {kb.name}
    </span>

    {kb.nickname && (
      <div
        className={cn(
          'max-w-1/4 shrink truncate rounded-md border px-2 py-0.5 text-xs',
          'border-line-subtle bg-sunken text-fg-muted',
          isDisabled && 'text-fg-disabled',
        )}
        title={kb.nickname}
      >
        {kb.nickname}
      </div>
    )}

    {kb.embd_id && (
      <div
        className={cn(
          'flex max-w-[38%] shrink items-center rounded-radius-md border border-line-subtle bg-sunken px-space-sm py-space-2xs',
          isDisabled && 'opacity-60',
        )}
      >
        <EmbeddingModelLabel modelId={kb.embd_id} className="text-fg-muted" />
      </div>
    )}
  </div>
)

export const KnowledgeBaseSelector: FC<KnowledgeBaseSelectorProps> = ({
  selectedIds,
  onChange,
  knowledgeBases,
  extraKnowledgeBases = EMPTY_KNOWLEDGE_BASES,
  onLoadMore,
  placeholder,
  disabled = false,
  className,
  showLabel = true,
  label,
  tooltip,
  ...control
}) => {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const {
    searchValue,
    setSearchValue,
    selectedKbs,
    displayKbs,
    isDisabled,
    isSearching,
    isError,
    retry,
    hasNextPage,
    loadMore,
  } = useKnowledgeSelector(
    selectedIds,
    knowledgeBases,
    extraKnowledgeBases,
    open,
    onLoadMore,
  )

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
    <div className={cn('space-y-2', className)}>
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
          {...control}
          disabled={disabled}
          selections={selectedIds.map((id, index) => {
            const kb = selectedKbs[index]
            return {
              value: id,
              label: kb?.name || id,
              badge: { tone: 'info', className: 'max-w-[min(100%,15rem)]' },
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
                items:
                  isError || isSearching
                    ? []
                    : displayKbs.map((kb) => ({
                        kb,
                        value: kb.id,
                        disabled: isDisabled(kb),
                      })),
              },
            ]}
            input={{
              placeholder: t(
                'knowledge.shared.knowledgeBaseSelector.searchPlaceholder',
              ),
            }}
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
                t('knowledge.shared.knowledgeBaseSelector.empty')
              )
            }
            footer={
              <div className="flex shrink-0 flex-wrap items-center gap-space-xs border-t border-line-subtle p-space-xs">
                {hasNextPage && !isSearching && !isError && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={loadMore}
                  >
                    {t('common.more')}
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
            {({ kb, disabled: disabledOption }) => (
              <KnowledgeBaseOptionLabel
                kb={kb}
                isSelected={selectedIds.includes(kb.id)}
                isDisabled={disabledOption}
              />
            )}
          </Command>
        </PopoverContent>
      </Popover>
    </div>
  )
}
