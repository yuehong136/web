import { useTranslation } from 'react-i18next'
import {
  Table,
  TableBody,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { RecordList } from '@/components/patterns/record-list'
import { useIsPhone } from '@/hooks/use-media-query'
import { cn } from '@/lib/utils'
import { LogTabType } from './constants'
import type { LogTableItem } from './types'
import { LogRecord, LogTableRow } from './components/log-table-row'
import {
  LogTableEmptyState,
  LogTableSkeleton,
} from './components/log-table-state'

interface LogTableProps {
  data: LogTableItem[]
  isLoading?: boolean
  activeTab: LogTabType
  onViewDetail: (item: LogTableItem) => void
  /** The log shown in the Inspector. */
  activeId?: string
}

/** File or dataset log rows; the page footer owns the pager. */
export function LogTable({
  data,
  isLoading,
  activeTab,
  onViewDetail,
  activeId,
}: LogTableProps) {
  const { t } = useTranslation()
  const phone = useIsPhone()
  const isFileLogs = activeTab === LogTabType.FILE_LOGS

  if (isLoading) {
    return <LogTableSkeleton />
  }

  if (!data || data.length === 0) {
    return <LogTableEmptyState />
  }

  const row = (item: LogTableItem) => ({
    item,
    activeTab,
    onViewDetail,
    active: item.id === activeId,
  })
  const label = t(`knowledge.logs.tabs.${activeTab}`)
  if (phone)
    return (
      <RecordList label={label}>
        {data.map((item) => (
          <LogRecord key={item.id} {...row(item)} />
        ))}
      </RecordList>
    )

  const head = 'h-auto px-space-base py-space-xs whitespace-nowrap'
  return (
    <Table aria-label={label}>
      <TableHeader className="sticky top-0 z-10 bg-surface">
        <TableRow className="hover:bg-transparent">
          {isFileLogs && (
            <>
              <TableHead className={cn(head, 'pl-space-md')}>
                {t('knowledge.logs.table.fileName')}
              </TableHead>
              <TableHead className={head}>
                {t('knowledge.logs.table.source')}
              </TableHead>
              <TableHead className={head}>
                {t('knowledge.logs.table.pipeline')}
              </TableHead>
            </>
          )}
          <TableHead className={cn(head, !isFileLogs && 'pl-space-md')}>
            {t('knowledge.logs.table.startTime')}
          </TableHead>
          <TableHead className={head}>
            {isFileLogs
              ? t('knowledge.logs.table.taskType')
              : t('knowledge.logs.table.processingType')}
          </TableHead>
          <TableHead className={head}>
            {t('knowledge.logs.table.status')}
          </TableHead>
          <TableHead className={cn(head, 'w-px')}>
            <span className="sr-only">{t('knowledge.logs.table.actions')}</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {data.map((item) => (
          <LogTableRow key={item.id} {...row(item)} />
        ))}
      </TableBody>
    </Table>
  )
}
