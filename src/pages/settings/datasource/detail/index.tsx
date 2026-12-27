'use client'

import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowLeft } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { datasourceAPI, type DataSourceSetRequest } from '@/api/datasource'
import { DynamicForm } from '@/components/dynamic-form'
import {
  PageEmptyState,
  PageHeader,
  PageLoadingState,
  SectionCard,
} from '@/components/patterns'
import { Button } from '@/components/ui/button'
import {
  datasourceKeys,
  useDataSourceLogs,
  useUpdateDataSourceStatus,
  useFetchDataSourceDetail,
  useTestDataSource,
} from '@/hooks/use-datasource-request'
import { useDataSourceFormFields, useDataSourceInfo } from '../constants'
import {
  boxAuthorizationField,
  googleReplacementField,
  googleTokenField,
} from '../constants/form-fields'
import { DataSourceKey, type FormFieldConfig } from '../types'
import { DataSourceLogsTable } from './logs-table'
import { ConnectorLogo } from '../components/connector-logo'
import { DataSourceStatusDot, isDataSourceActive } from './status-display'
import { SyncOverview } from './sync-overview'
import { DataSourceActions, getScheduleFields } from './schedule-controls'
import {
  getDataSourceDefaultValues,
  prepareDataSourceValues,
  validateDataSourceValues,
} from '@/pages/settings/datasource/constants/form-values'

/** Data source configuration and sync operations console. */
export default function DataSourceDetailPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const id = searchParams.get('id') || ''
  const queryClient = useQueryClient()

  const { data: detail, isFetching } = useFetchDataSourceDetail(id)
  const { updateStatus, isLoading: statusLoading } =
    useUpdateDataSourceStatus(id)
  const { dataSourceInfo } = useDataSourceInfo()
  const { formFields, baseFields } = useDataSourceFormFields()
  const [saveLoading, setSaveLoading] = useState(false)
  const [savedForm, setSavedForm] = useState<{
    id: string
    values: Record<string, unknown>
  }>()
  const { handleTest, isTesting } = useTestDataSource(
    id,
    detail?.source === DataSourceKey.BIGQUERY
      ? 'datasource.bigQuery.testFailed'
      : detail?.source === DataSourceKey.OUTLOOK
        ? 'datasource.microsoft.outlookTestFailed'
        : undefined,
  )

  const isActive = isDataSourceActive(detail?.status)
  const logsState = useDataSourceLogs(id, isActive)

  const source = detail?.source
  const fields = useMemo<FormFieldConfig[]>(() => {
    if (!source) return []
    const sourceFields = (formFields[source] || []).map((field) => {
      if (
        source === DataSourceKey.BIGQUERY &&
        field.name === 'config.credentials.service_account_json'
      )
        return {
          ...field,
          required: false,
          placeholder: t('datasource.bigQuery.saved'),
        }
      if (
        source === DataSourceKey.BOX &&
        field.name === 'config.credentials.box_tokens'
      )
        return boxAuthorizationField(t, true, saveLoading)
      if (
        (source === DataSourceKey.GMAIL ||
          source === DataSourceKey.GOOGLE_DRIVE) &&
        field.name === 'config.credentials.google_tokens'
      )
        return googleTokenField(t, source, saveLoading)
      return field
    })
    const readOnlyBaseFields = baseFields.map((field) =>
      field.name === 'name' ? { ...field, disabled: true } : field,
    )
    return [
      ...readOnlyBaseFields,
      ...(source === DataSourceKey.GMAIL ||
      source === DataSourceKey.GOOGLE_DRIVE
        ? [googleReplacementField(t, saveLoading)]
        : []),
      ...sourceFields,
      ...getScheduleFields(source, t),
    ].map((field) => ({ ...field, disabled: field.disabled || saveLoading }))
  }, [baseFields, source, formFields, t, saveLoading])

  const handleSave = async (values: Record<string, unknown>) => {
    if (!detail || saveLoading) return false

    const errorKey = validateDataSourceValues(detail.source, values)
    if (errorKey) {
      toast.error(t(errorKey))
      return false
    }
    try {
      setSaveLoading(true)
      const preparedValues = prepareDataSourceValues(
        detail.source,
        values,
        detail.config,
      )
      const data: DataSourceSetRequest = {
        ...preparedValues,
        id: detail.id,
        name: detail.name,
        source: detail.source,
        refresh_freq: Number(values.refresh_freq),
        prune_freq: Number(values.prune_freq),
        timeout_secs: Number(values.timeout_secs),
        reschedule: true,
        config:
          (preparedValues.config as Record<string, unknown>) || detail.config,
      }
      const saved = await datasourceAPI.connector.set(data)
      queryClient.setQueryData(datasourceKeys.detail(id), saved)
      await queryClient.invalidateQueries({ queryKey: datasourceKeys.all })
      setSavedForm({
        id: detail.id,
        values:
          detail.source === DataSourceKey.BIGQUERY ||
          detail.source === DataSourceKey.BOX ||
          detail.source === DataSourceKey.GMAIL ||
          detail.source === DataSourceKey.GOOGLE_DRIVE
            ? getDataSourceDefaultValues(detail.source, saved)
            : values,
      })
      toast.success(t('common.saved'))
      return true
    } catch {
      toast.error(t('common.saveFailed'))
      return false
    } finally {
      setSaveLoading(false)
    }
  }

  if (isFetching && !detail) {
    return (
      <PageLoadingState
        title={t('datasource.loadingDetail')}
        description={t('datasource.loadingDetailDescription')}
      />
    )
  }

  if (!detail) {
    return (
      <PageEmptyState
        title={t('datasource.notFound')}
        description={t('datasource.notFoundDescription')}
        action={
          <Button
            variant="outline"
            onClick={() => navigate('/settings/datasource')}
          >
            {t('datasource.backToList')}
          </Button>
        }
      />
    )
  }

  const sourceInfo = dataSourceInfo[detail.source]

  return (
    <div className="h-full overflow-y-auto bg-surface">
      <PageHeader
        compact
        align="center"
        titleSize="md"
        title={detail.name}
        description={sourceInfo?.name}
        leading={
          <>
            <Button
              variant="ghost"
              size="sm"
              className="gap-space-xs"
              onClick={() => navigate('/settings/datasource')}
            >
              <ArrowLeft className="size-icon-sm" aria-hidden="true" />
              {t('common.back')}
            </Button>
            {sourceInfo ? (
              <ConnectorLogo icon={sourceInfo.icon} size="lg" />
            ) : null}
          </>
        }
        actions={<DataSourceStatusDot status={detail.status} />}
      />

      <main className="p-space-lg">
        <div className="mx-auto grid w-full max-w-7xl grid-cols-1 gap-space-lg xl:grid-cols-3">
          <SectionCard
            title={t('datasource.configuration')}
            className="xl:col-span-2"
          >
            <DynamicForm.Root
              key={detail.id}
              fields={fields}
              onSubmit={handleSave}
              defaultValues={{
                refresh_freq: 5,
                prune_freq: 5,
                timeout_secs: 1740,
                ...getDataSourceDefaultValues(detail.source, detail),
              }}
              labelClassName="font-normal"
            >
              <div className="mt-space-lg flex flex-wrap items-center justify-end gap-space-sm border-t border-line-subtle pt-space-base">
                {source &&
                  [
                    DataSourceKey.BIGQUERY,
                    DataSourceKey.REST_API,
                    DataSourceKey.TEAMS,
                    DataSourceKey.ONEDRIVE,
                    DataSourceKey.OUTLOOK,
                  ].includes(source) && (
                    <>
                      <p className="text-sm text-fg-muted">
                        {t('datasource.restApi.testSavedConfig')}
                      </p>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={handleTest}
                        disabled={saveLoading || isTesting}
                        aria-busy={isTesting}
                      >
                        {t(
                          isTesting
                            ? 'datasource.restApi.testing'
                            : 'datasource.restApi.testConnection',
                        )}
                      </Button>
                    </>
                  )}
                <DataSourceActions
                  status={detail.status}
                  savedValues={
                    savedForm?.id === detail.id ? savedForm.values : undefined
                  }
                  busy={saveLoading || isTesting || statusLoading}
                  onSave={handleSave}
                  onStatus={updateStatus}
                />
              </div>
            </DynamicForm.Root>
          </SectionCard>

          <SyncOverview
            status={detail.status}
            logs={logsState.logs}
            refreshFreq={detail.refresh_freq}
          />

          <SectionCard
            title={t('datasource.syncHistory')}
            padding="none"
            className="xl:col-span-3"
          >
            <div className="p-space-lg">
              <DataSourceLogsTable state={logsState} />
            </div>
          </SectionCard>
        </div>
      </main>
    </div>
  )
}
