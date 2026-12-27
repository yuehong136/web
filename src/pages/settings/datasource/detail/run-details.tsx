import { useTranslation } from 'react-i18next'
import { formatDate } from '@/lib/utils'
import { getCurrentLanguage } from '@/locales/i18n'
import { DataSourceStatus, type IDataSourceLog } from '../types'
import { explainSyncError } from './sync-error'
import { finishedAt, startedAt } from './sync-status'
import { RawMessage } from './raw-message'

const time = (value?: number) => (value ? formatDate(value) : undefined)

/** Exact times and the connector's own message for one run. */
export function RunDetails({ log }: { log: IDataSourceLog }) {
  const { t } = useTranslation()
  const ended = log.status !== DataSourceStatus.RUNNING && finishedAt(log)
  const cursor = log.poll_range_end || log.poll_range_start
  const facts = [
    { key: 'logStartedAt', value: time(startedAt(log)) },
    { key: 'logFinishedAt', value: time(ended || undefined) },
    { key: 'logCursor', value: time(cursor ? Date.parse(cursor) : undefined) },
    {
      // Goes on from run to run: a document that changed is counted again, one
      // that was removed is not taken off.
      key: 'logDocsIndexed',
      value:
        log.task_type === 'prune'
          ? undefined
          : log.total_docs_indexed?.toLocaleString(getCurrentLanguage()),
    },
  ] as const
  return (
    <div className="flex min-w-0 flex-col gap-space-sm text-xs text-fg-muted">
      {log.status === DataSourceStatus.FAILED ? (
        <p>
          {t(
            `datasource.syncError.${explainSyncError(log.error_msg).kind}.next`,
          )}
        </p>
      ) : null}
      {log.error_msg ? <RawMessage message={log.error_msg} /> : null}
      <dl className="ds-run-times">
        {facts.map(({ key, value }) =>
          value ? (
            <div key={key} className="flex gap-space-xs">
              <dt className="text-fg-subtle">{t(`datasource.${key}`)}</dt>
              <dd className="tabular-nums">{value}</dd>
            </div>
          ) : null,
        )}
      </dl>
    </div>
  )
}
