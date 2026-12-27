import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import { StatusDot, type StatusDotTone } from '@/components/patterns/status-dot'
import { DataSourceStatus } from '../types'

// A sync run is a background job, not an AI moment, so running reads as info.
const SOURCE_TONES: Record<DataSourceStatus, StatusDotTone> = {
  [DataSourceStatus.PENDING]: 'neutral',
  [DataSourceStatus.RUNNING]: 'info',
  [DataSourceStatus.SCHEDULED]: 'success',
  [DataSourceStatus.PAUSED]: 'warning',
  [DataSourceStatus.COMPLETED]: 'success',
  [DataSourceStatus.FAILED]: 'error',
}

const RUN_TONES: Record<DataSourceStatus, StatusDotTone> = {
  ...SOURCE_TONES,
  [DataSourceStatus.SCHEDULED]: 'neutral',
  [DataSourceStatus.PAUSED]: 'neutral',
}

const sourceStatusLabel = (t: TFunction, status: DataSourceStatus) =>
  t(`datasource.sync.status.${status}`)

/** How a source is doing, for connector cards. */
export function DataSourceStatusDot({
  status = DataSourceStatus.PENDING,
}: {
  status?: DataSourceStatus
}) {
  const { t } = useTranslation()
  return (
    <StatusDot
      tone={SOURCE_TONES[status]}
      label={sourceStatusLabel(t, status)}
    />
  )
}

function runStatusLabel(t: TFunction, status: DataSourceStatus): string {
  switch (status) {
    case DataSourceStatus.RUNNING:
      return t('datasource.statusRunning')
    case DataSourceStatus.SCHEDULED:
      return t('datasource.statusScheduled')
    // A stopped run never goes on; the next one starts afresh.
    case DataSourceStatus.PAUSED:
      return t('datasource.statusCancelled')
    case DataSourceStatus.COMPLETED:
      return t('datasource.statusCompleted')
    case DataSourceStatus.FAILED:
      return t('datasource.statusFailed')
    default:
      return t('datasource.statusPending')
  }
}

/** How one run in the history went. */
export function RunStatusDot({ status }: { status: DataSourceStatus }) {
  const { t } = useTranslation()
  return (
    <StatusDot tone={RUN_TONES[status]} label={runStatusLabel(t, status)} />
  )
}
