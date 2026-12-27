import { RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useFetchKnowledgeOwners } from '@/hooks/use-knowledge-request'
import { useAuthStore } from '@/stores/auth'
import { useTranslation } from 'react-i18next'
import {
  FilterBar,
  type FilterDefinition,
  type CollectionView,
} from '@/components/patterns'
import type { KnowledgeGroupBy, KnowledgeTimeFormat } from './types'

interface KnowledgeListFilterBarProps {
  owners: string[]
  onOwnersChange: (owners: string[]) => void
  search: string
  onSearchChange: (value: string) => void
  sortDescending: boolean
  onSortDescendingChange: (descending: boolean) => void
  groupBy: KnowledgeGroupBy
  onGroupByChange: (groupBy: KnowledgeGroupBy) => void
  timeFormat: KnowledgeTimeFormat
  onTimeFormatChange: (format: KnowledgeTimeFormat) => void
  view: CollectionView
  onViewChange: (view: CollectionView) => void
}

const GROUP_BY: KnowledgeGroupBy[] = ['content', 'permission', 'none']
const TIME_FORMATS: KnowledgeTimeFormat[] = ['detailed', 'compact', 'relative']

/**
 * Keyword and owner filters, one sort/display menu with the
 * grouping, and the list/grid switch.
 */
export function KnowledgeListFilterBar({
  owners,
  onOwnersChange,
  search,
  onSearchChange,
  sortDescending,
  onSortDescendingChange,
  groupBy,
  onGroupByChange,
  timeFormat,
  onTimeFormatChange,
  view,
  onViewChange,
}: KnowledgeListFilterBarProps) {
  const { t } = useTranslation()
  const actor = useAuthStore((state) => state.user?.id)
  const {
    data = [],
    isLoading,
    isError,
    refetch,
  } = useFetchKnowledgeOwners(actor)
  const labelFrequency = new Map<string, number>()
  for (const { label } of data)
    labelFrequency.set(label, (labelFrequency.get(label) ?? 0) + 1)
  const options: FilterDefinition['options'] = data.map(
    ({ id, label, count }) => ({
      value: id,
      label:
        id === actor
          ? t('common.ownerSelf')
          : !label.trim()
            ? id
            : labelFrequency.get(label) === 1
              ? label
              : label + ' · ' + id.slice(-8),
      count,
    }),
  )
  // A revoked or deleted owner must still be individually removable.
  for (const id of owners) {
    if (!options.some((option) => option.value === id)) {
      options.push({ value: id, label: id })
    }
  }
  const owner = {
    key: 'owner',
    label: t('common.owner'),
    options,
    value: owners,
  }
  return (
    <FilterBar
      search={{
        value: search,
        onChange: onSearchChange,
        placeholder: t('knowledge.list.searchPlaceholder'),
      }}
      filters={options.length ? [owner] : []}
      actions={
        isError ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => void refetch()}
          >
            <RefreshCw className="size-icon-xs" aria-hidden="true" />
            {t('common.owner')} · {t('common.retry')}
          </Button>
        ) : isLoading ? (
          <output className="text-xs text-fg-muted">
            {t('common.owner')} · {t('common.loading')}
          </output>
        ) : undefined
      }
      onFilterChange={(_, next) => onOwnersChange(next)}
      onClearFilters={() => onOwnersChange([])}
      sort={{
        value: sortDescending ? 'desc' : 'asc',
        onChange: (value) => onSortDescendingChange(value === 'desc'),
        options: [
          { value: 'desc', label: t('knowledge.list.sort.updatedDesc') },
          { value: 'asc', label: t('knowledge.list.sort.updatedAsc') },
        ],
      }}
      display={[
        {
          key: 'group',
          label: t('knowledge.list.groupBy.label'),
          value: groupBy,
          onChange: (value) => onGroupByChange(value as KnowledgeGroupBy),
          options: GROUP_BY.map((value) => ({
            value,
            label: t(`knowledge.list.groupBy.${value}`),
          })),
        },
        {
          key: 'time',
          label: t('knowledge.list.timeFormat.label'),
          value: timeFormat,
          onChange: (value) => onTimeFormatChange(value as KnowledgeTimeFormat),
          options: TIME_FORMATS.map((value) => ({
            value,
            label: t(`knowledge.list.timeFormat.${value}`),
          })),
        },
      ]}
      view={{ value: view, onChange: onViewChange }}
    />
  )
}
