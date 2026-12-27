import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ChevronDown } from 'lucide-react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { Skeleton } from '@/components/ui/skeleton'
import { ROUTES } from '@/constants'
import { dataSourceLogsOptions } from '@/hooks/use-datasource-request'
import { formatDate, formatRelativeTime } from '@/lib/utils'
import { explainSyncError } from '../detail/sync-error'
import { describeSync, finishedAt } from '../detail/sync-status'
import { describeResult } from '../detail/sync-text'
import { useNow } from '../detail/use-now'
import { dataSourceDetailPath } from '../source-path'
import { DataSourceStatus, type IDataSource } from '../types'

/**
 * When a source last ran, what that brought in and which knowledge bases it
 * feeds. The list request carries only the status, so the runs of one source
 * are read when somebody asks for them, not for every card.
 */
export function LastSync({ source }: { source: IDataSource }) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const warm = () =>
    void queryClient.prefetchQuery(dataSourceLogsOptions(source.id))
  const label =
    source.status === DataSourceStatus.FAILED
      ? 'datasource.lastSync.why'
      : 'datasource.lastSync.label'
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={t(`${label}Named`, { name: source.name })}
          onPointerEnter={warm}
          className="relative z-10 flex items-center gap-space-2xs rounded-radius-sm text-xs text-fg-muted focus-ring transition-colors hover:text-fg aria-expanded:text-fg"
        >
          {t(label)}
          <ChevronDown
            aria-hidden="true"
            className="size-icon-xs transition-transform in-aria-expanded:rotate-180"
          />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        aria-label={t(`${label}Named`, { name: source.name })}
        className="w-80 text-sm"
      >
        {/* A run that ends while this is open leaves new rows to read. */}
        <Summary key={source.status} source={source} />
      </PopoverContent>
    </Popover>
  )
}

function Summary({ source }: { source: IDataSource }) {
  const { t } = useTranslation()
  const now = useNow()
  const { data, isPending, isError, refetch } = useQuery(
    dataSourceLogsOptions(source.id),
  )
  if (isPending)
    return (
      <div role="status" aria-busy="true">
        <span className="sr-only">{t('common.loading')}</span>
        <Skeleton className="h-4 w-3/5" />
        <Skeleton className="mt-space-sm w-4/5" />
        <Skeleton className="mt-space-md w-2/5" />
      </div>
    )
  if (isError)
    return (
      <div role="alert" className="flex flex-col items-start gap-space-sm">
        <p>{t('datasource.historyError')}</p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void refetch()}
        >
          {t('common.retry')}
        </Button>
      </div>
    )

  const state = describeSync(source.status, data, now)
  const run = state.failure ?? state.lastRun
  const ended = run && finishedAt(run)
  const reason =
    run?.status === DataSourceStatus.FAILED
      ? explainSyncError(run.error_msg)
      : undefined
  return (
    <div className="flex flex-col gap-space-sm">
      {state.linked === false ? (
        <p>{t('datasource.sync.unlinkedHint')}</p>
      ) : run ? (
        <div>
          <p className="font-medium">
            {reason
              ? t(`datasource.syncError.${reason.kind}.reason`, {
                  count: reason.count,
                })
              : describeResult(t, run)}
          </p>
          {ended ? (
            <p className="mt-space-2xs text-xs text-fg-muted">
              <time title={formatDate(ended)}>{formatRelativeTime(ended)}</time>
            </p>
          ) : null}
        </div>
      ) : (
        <p>{t('datasource.lastSync.none')}</p>
      )}
      {state.knowledgeBases.length ? (
        <div className="text-xs text-fg-muted">
          <p>{t('datasource.sync.into')}</p>
          <ul className="mt-space-2xs flex flex-col gap-space-2xs text-fg">
            {state.knowledgeBases.map(({ id, name }) => (
              <li key={id} className="flex">
                <Link
                  to={`${ROUTES.KNOWLEDGE}/${encodeURIComponent(id)}`}
                  className="truncate rounded-radius-sm underline-offset-4 focus-ring hover:underline"
                >
                  {name}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <Link
        to={dataSourceDetailPath(source.id)}
        className="self-start rounded-radius-sm text-xs text-accent-fg underline-offset-4 focus-ring hover:underline"
      >
        {t('datasource.lastSync.open')}
      </Link>
    </div>
  )
}
