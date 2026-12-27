import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Lock } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { DetailTemplate } from '@/components/page-templates/detail-template'
import {
  PageEmptyState,
  PageErrorState,
} from '@/components/patterns/page-states'
import { Button } from '@/components/ui/button'
import {
  datasourceKeys,
  useChangeDataSourceSync,
  useDataSourceLogs,
  useFetchDataSourceDetail,
  useLatestDataSourceLogs,
} from '@/hooks/use-datasource-request'
import { useSettingsCrumbs } from '../../use-settings-crumbs'
import { ConnectorLogo } from '../components/connector-logo'
import { useDataSourceInfo } from '../constants'
import type { IDataSource } from '../types'
import { isNoAccess } from '../access'
import { ConfigForm } from './config-form'
import { DetailSkeleton, SettingsSkeleton } from './detail-skeleton'
import { DataSourceLogsTable } from './logs-table'
import { openSection, SETTINGS_HEADING } from './section-id'
import { SyncPanel } from './sync-panel'
import { isDataSourceActive } from './sync-status'
import '../datasource.css'

const LIST_PATH = '/settings/datasource'

/** One data source: how syncing goes, what it did, and its settings. */
export default function DataSourceDetailPage() {
  const [searchParams] = useSearchParams()
  const id = searchParams.get('id') || ''
  return <DataSource key={id} id={id} />
}

function DataSource({ id }: { id: string }) {
  const { t } = useTranslation()
  const {
    data: detail,
    error,
    isFetching,
    isCurrent,
    hasFailed,
    refetch,
  } = useFetchDataSourceDetail(id)
  // Saving sends every setting, credentials included. An older copy shows how
  // the source is doing, but the form waits until it has been read again. A
  // later request that fails takes nothing away from it.
  const [isRead, setIsRead] = useState(false)
  if (isCurrent && !isRead) setIsRead(true)
  const failed = !isRead && hasFailed

  if (detail && !failed)
    return <DataSourceDetail detail={detail} isRead={isRead} />
  if (id && !failed) return <DetailSkeleton />

  const back = (
    <Button asChild variant="outline">
      <Link to={LIST_PATH}>{t('datasource.backToList')}</Link>
    </Button>
  )
  return !id || isNoAccess(error) ? (
    <PageEmptyState
      icon={<Lock className="size-icon-lg" aria-hidden="true" />}
      title={t('datasource.notFound')}
      description={t('datasource.notFoundDescription')}
      action={back}
    />
  ) : (
    <PageErrorState
      title={t('datasource.loadDetailFailed')}
      description={t('datasource.loadFailedDescription')}
      action={
        <>
          {back}
          <Button loading={isFetching} onClick={() => void refetch()}>
            {t('common.retry')}
          </Button>
        </>
      }
    />
  )
}

function DataSourceDetail({
  detail,
  isRead,
}: {
  detail: IDataSource
  /** The settings are those the source has now. */
  isRead: boolean
}) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const { dataSourceInfo } = useDataSourceInfo()
  const { id, status } = detail
  const active = isDataSourceActive(status)
  const latest = useLatestDataSourceLogs(id, active)
  const history = useDataSourceLogs(id, active)
  const { changeSync, pendingChange } = useChangeDataSourceSync(id)
  const [dirty, setDirty] = useState(false)
  const [dock, setDock] = useState<HTMLElement | null>(null)

  // The run that ended a sync is newer than the runs fetched along with it.
  const shownStatus = useRef(status)
  useEffect(() => {
    if (shownStatus.current === status) return
    shownStatus.current = status
    void queryClient.invalidateQueries({ queryKey: datasourceKeys.allLogs(id) })
  }, [id, queryClient, status])

  const type = dataSourceInfo[detail.source]
  const crumbs = useSettingsCrumbs({
    label: t('layout.pageTitles.datasource'),
    to: LIST_PATH,
  })

  return (
    <DetailTemplate
      title={detail.name}
      crumbs={crumbs}
      context={type?.name}
      leading={type ? <ConnectorLogo icon={type.icon} size="md" /> : null}
      subline={<p className="text-xs text-fg-subtle">{type?.name}</p>}
      bodyScroll="none"
    >
      <div className="ds-scroll h-full overflow-y-auto bg-surface">
        <div className="ds-detail mx-auto flex w-full flex-col gap-space-xl p-space-md sm:px-space-xl">
          <SyncPanel
            status={status}
            history={latest.data}
            historyLoading={latest.isPending}
            dirty={dirty}
            pending={pendingChange}
            onChange={changeSync}
            onFix={openSection}
          />

          {latest.data?.total === 0 ? null : (
            <section aria-labelledby="datasource-history">
              <h2
                id="datasource-history"
                className="mb-space-sm text-base font-semibold text-fg"
              >
                {t('datasource.syncHistory')}
              </h2>
              <DataSourceLogsTable state={history} />
            </section>
          )}

          <section aria-labelledby={SETTINGS_HEADING}>
            <h2
              id={SETTINGS_HEADING}
              tabIndex={-1}
              className="mb-space-base text-base font-semibold text-fg outline-hidden"
            >
              {t('datasource.configuration')}
            </h2>
            {isRead ? (
              <ConfigForm
                detail={detail}
                linked={latest.data && latest.data.total > 0}
                dock={dock}
                dirty={dirty}
                onDirtyChange={setDirty}
              />
            ) : (
              <SettingsSkeleton />
            )}
          </section>

          <div ref={setDock} className="ds-save-anchor" />
        </div>
      </div>
    </DetailTemplate>
  )
}
