import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { ChevronRight } from 'lucide-react'
import { RecordList, RecordRow } from '@/components/patterns/record-list'
import { Button } from '@/components/ui/button'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import { Pagination } from '@/components/ui/pagination'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import type { useDataSourceLogs } from '@/hooks/use-datasource-request'
import { useIsPhone } from '@/hooks/use-media-query'
import { cn } from '@/lib/utils'
import { DataSourceStatus, type IDataSourceLog } from '../types'
import { RunDetails } from './run-details'
import { RunStatusDot } from './status-display'
import { describeRun, runTime } from './sync-text'
import { useNow } from './use-now'

const taskLabel = (t: TFunction, log: IDataSourceLog) =>
  t(log.task_type === 'prune' ? 'datasource.taskPrune' : 'datasource.taskSync')

/** A run that has not started has nothing more to say. */
const hasDetails = (log: IDataSourceLog) =>
  log.status !== DataSourceStatus.SCHEDULED &&
  log.status !== DataSourceStatus.PENDING

function RunTime({ log }: { log: IDataSourceLog }) {
  const time = runTime(log)
  return time ? <time title={time.exact}>{time.relative}</time> : null
}

export function HistorySkeleton() {
  const { t } = useTranslation()
  return (
    <div role="status" aria-busy="true" className="ds-history-frame">
      <span className="sr-only">{t('common.loading')}</span>
      {['w-3/5', 'w-2/5', 'w-1/2'].map((width) => (
        <div
          key={width}
          className="flex h-11 items-center gap-space-lg border-b border-line-subtle px-space-md last:border-b-0"
        >
          <Skeleton className="w-16 shrink-0" />
          <Skeleton className={width} />
        </div>
      ))}
    </div>
  )
}

/**
 * Every run, newest first: how it went and what it brought in. A row unfolds
 * to its exact times and, where it failed, the connector's own message.
 */
export function DataSourceLogsTable({
  state,
}: {
  state: ReturnType<typeof useDataSourceLogs>
}) {
  const { t } = useTranslation()
  const phone = useIsPhone()
  const now = useNow()
  const { logs, total, error, isPending, isPlaceholderData, pagination } = state

  if (isPending) return <HistorySkeleton />

  if (error && !logs.length)
    return (
      <div
        role="alert"
        className="ds-history-frame flex flex-wrap items-center gap-space-sm p-space-md text-sm text-fg-muted"
      >
        <span className="min-w-0 flex-1 basis-48">
          {t('datasource.historyError')}
        </span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void state.refetch()}
        >
          {t('common.retry')}
        </Button>
      </div>
    )

  return (
    <div
      aria-busy={isPlaceholderData || undefined}
      className={cn('transition-opacity', isPlaceholderData && 'opacity-50')}
    >
      {phone ? (
        <RecordList framed label={t('datasource.syncHistory')}>
          {logs.map((log) => {
            const time = runTime(log)
            const result = describeRun(t, log, now)
            // What went wrong is read in full, the rest fits the second line.
            const wrong =
              log.status === DataSourceStatus.FAILED || log.error_count > 0
            return (
              <RecordRow
                key={log.id}
                title={log.kb_name}
                status={<RunStatusDot status={log.status} />}
                facts={[
                  {
                    key: 'task',
                    label: t('datasource.logTask'),
                    value: taskLabel(t, log),
                  },
                  time && {
                    key: 'time',
                    label: t('datasource.logTime'),
                    value: time.relative,
                  },
                  !wrong && {
                    key: 'result',
                    label: t('datasource.logSummary'),
                    value: result,
                  },
                ]}
                note={wrong ? result : undefined}
                detail={hasDetails(log) ? <RunDetails log={log} /> : undefined}
              />
            )
          })}
        </RecordList>
      ) : (
        <Table wrapperClassName="ds-history-frame">
          <TableHeader className="bg-sunken">
            <TableRow>
              <TableHead>{t('datasource.logStatus')}</TableHead>
              <TableHead>{t('datasource.logTask')}</TableHead>
              <TableHead>{t('datasource.logKnowledgeBase')}</TableHead>
              <TableHead className="w-1/2">
                {t('datasource.logSummary')}
              </TableHead>
              <TableHead>{t('datasource.logTime')}</TableHead>
              <TableHead>
                <span className="sr-only">{t('datasource.sync.details')}</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {logs.map((log) => (
              <Collapsible
                key={log.id}
                render={
                  <TableRow className="ds-run group/run relative last:border-b-0" />
                }
              >
                <TableCell className="whitespace-nowrap">
                  <RunStatusDot status={log.status} />
                </TableCell>
                <TableCell className="whitespace-nowrap text-fg-muted">
                  {taskLabel(t, log)}
                </TableCell>
                <TableCell className="wrap-anywhere text-fg">
                  {log.kb_name}
                </TableCell>
                <TableCell className="wrap-anywhere text-fg">
                  {describeRun(t, log, now)}
                  {hasDetails(log) ? (
                    <CollapsibleContent className="relative z-10 pt-space-sm">
                      <RunDetails log={log} />
                    </CollapsibleContent>
                  ) : null}
                </TableCell>
                <TableCell className="whitespace-nowrap text-fg-muted">
                  <RunTime log={log} />
                </TableCell>
                <TableCell>
                  {hasDetails(log) ? (
                    <CollapsibleTrigger
                      aria-label={t('datasource.sync.detailsFor', {
                        name: log.kb_name,
                      })}
                      className="record-open flex text-fg-subtle outline-hidden"
                    >
                      <ChevronRight
                        aria-hidden="true"
                        className="size-icon-sm transition-transform group-data-open/run:rotate-90"
                      />
                    </CollapsibleTrigger>
                  ) : null}
                </TableCell>
              </Collapsible>
            ))}
          </TableBody>
        </Table>
      )}

      {total > pagination.pageSize ? (
        <div className="mt-space-base flex justify-end">
          <Pagination
            total={total}
            current={pagination.page}
            pageSize={pagination.pageSize}
            onChange={state.setPage}
          />
        </div>
      ) : null}
    </div>
  )
}
