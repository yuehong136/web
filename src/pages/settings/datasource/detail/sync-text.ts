import type { TFunction } from 'i18next'
import { getCurrentLanguage } from '@/locales/i18n'
import { formatDate, formatRelativeTime } from '@/lib/utils'
import { DataSourceStatus, type IDataSourceLog } from '../types'
import { explainSyncError } from './sync-error'
import { dueAt, finishedAt, startedAt } from './sync-status'

/** "in 25 minutes": how far ahead a run is, never less than a minute. */
export function formatUntil(time: number, now: number): string {
  const minutes = Math.max(1, Math.round((time - now) / 60_000))
  const hours = Math.round(minutes / 60)
  const [value, unit] =
    minutes < 60
      ? ([minutes, 'minute'] as const)
      : hours < 48
        ? ([hours, 'hour'] as const)
        : ([Math.round(hours / 24), 'day'] as const)
  return new Intl.RelativeTimeFormat(getCurrentLanguage()).format(value, unit)
}

/** What a finished run brought in; "0 new" reads as an error, so it is said. */
export function describeResult(t: TFunction, log: IDataSourceLog): string {
  if (log.task_type === 'prune')
    return t('datasource.pruneCompleted', {
      removed: log.docs_removed_from_index || 0,
      errors: log.error_count || 0,
    })
  const count = log.new_docs_indexed || 0
  const result = count
    ? t('datasource.sync.documents', { count })
    : t('datasource.sync.noChanges')
  return log.error_count
    ? `${result} · ${t('datasource.sync.documentErrors', { count: log.error_count })}`
    : result
}

/** One line for a run in the history. */
export function describeRun(
  t: TFunction,
  log: IDataSourceLog,
  now: number,
): string {
  switch (log.status) {
    case DataSourceStatus.SCHEDULED: {
      const due = dueAt(log)
      return due === undefined
        ? t('datasource.logSummaryScheduled')
        : due <= now
          ? t('datasource.readyToRun')
          : t('datasource.sync.startsIn', { time: formatUntil(due, now) })
    }
    case DataSourceStatus.RUNNING:
      return log.task_type === 'prune'
        ? t('datasource.pruneInProgress')
        : log.new_docs_indexed
          ? t('datasource.sync.documentsSoFar', { count: log.new_docs_indexed })
          : t('datasource.logSummaryRunning')
    case DataSourceStatus.PAUSED:
      return log.new_docs_indexed
        ? t('datasource.sync.stoppedAfter', { count: log.new_docs_indexed })
        : t('datasource.logSummaryPaused')
    case DataSourceStatus.FAILED: {
      const { kind, count } = explainSyncError(log.error_msg)
      return t(`datasource.syncError.${kind}.reason`, { count })
    }
    case DataSourceStatus.COMPLETED:
      return describeResult(t, log)
    default:
      return t('datasource.readyToRun')
  }
}

/** When a run started or ended, as "5 minutes ago" plus the exact time. */
export function runTime(log: IDataSourceLog) {
  // A run that is still ahead says when it is due in its summary.
  if (log.status === DataSourceStatus.SCHEDULED) return undefined
  const time =
    log.status === DataSourceStatus.RUNNING ? startedAt(log) : finishedAt(log)
  return time
    ? { relative: formatRelativeTime(time), exact: formatDate(time) }
    : undefined
}
