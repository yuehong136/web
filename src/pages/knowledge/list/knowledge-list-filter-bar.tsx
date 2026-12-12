import { useOwnerFilter } from '@/hooks/use-owner-filter'
import { useTranslation } from 'react-i18next'
import { FilterBar, type CollectionView } from '@/components/patterns'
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
  const owner = useOwnerFilter(owners)
  return (
    <FilterBar
      search={{
        value: search,
        onChange: onSearchChange,
        placeholder: t('knowledge.list.searchPlaceholder'),
      }}
      filters={[owner]}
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
