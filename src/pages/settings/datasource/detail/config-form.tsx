import { useId, useMemo, useState } from 'react'
import { flushSync } from 'react-dom'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { datasourceAPI, type DataSourceSetRequest } from '@/api/datasource'
import { DynamicForm } from '@/components/dynamic-form'
import { Button } from '@/components/ui/button'
import {
  datasourceKeys,
  useTestDataSource,
} from '@/hooks/use-datasource-request'
import { toast } from '@/lib/toast'
import { useDataSourceFormFields } from '../constants'
import { groupFields } from '../constants/field-groups'
import {
  boxAuthorizationField,
  googleReplacementField,
  googleTokenField,
} from '../constants/form-fields'
import {
  getDataSourceDefaultValues,
  prepareDataSourceValues,
  validateDataSourceValues,
} from '../constants/form-values'
import { DataSourceKey, type FormFieldConfig, type IDataSource } from '../types'
import { SaveBar } from './save-bar'
import { getScheduleFields } from './schedule-fields'
import { sectionId } from './section-id'

/** Sources whose saved settings the backend can try without a sync. */
const TESTABLE = new Set([
  DataSourceKey.BIGQUERY,
  DataSourceKey.REST_API,
  DataSourceKey.TEAMS,
  DataSourceKey.ONEDRIVE,
  DataSourceKey.OUTLOOK,
])

const isGoogle = (
  source: DataSourceKey,
): source is DataSourceKey.GMAIL | DataSourceKey.GOOGLE_DRIVE =>
  source === DataSourceKey.GMAIL || source === DataSourceKey.GOOGLE_DRIVE

const TEST_FAILURES: Partial<Record<DataSourceKey, string>> = {
  [DataSourceKey.BIGQUERY]: 'datasource.bigQuery.testFailed',
  [DataSourceKey.OUTLOOK]: 'datasource.microsoft.outlookTestFailed',
}

/**
 * The settings of one source by connection, scope and schedule. The name is
 * the page title: the backend keeps it as it was given.
 */
export function ConfigForm({
  detail,
  linked,
  dock,
  dirty,
  onDirtyChange,
}: {
  detail: IDataSource
  /** False when no knowledge base takes this source yet. */
  linked?: boolean
  /** Where the page keeps its save bar. */
  dock: HTMLElement | null
  dirty: boolean
  onDirtyChange: (dirty: boolean) => void
}) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const { formFields } = useDataSourceFormFields()
  const { id, source } = detail
  const formId = useId()
  const [saving, setSaving] = useState(false)
  const [savedValues, setSavedValues] = useState<Record<string, unknown>>()
  const [discards, setDiscards] = useState(0)

  const groups = useMemo(() => {
    const adapt = (field: FormFieldConfig): FormFieldConfig => {
      // Neither key is ever sent back; an empty field keeps the stored one.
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
        return boxAuthorizationField(t, true, saving, discards)
      if (isGoogle(source) && field.name === 'config.credentials.google_tokens')
        return googleTokenField(t, source, saving, discards)
      return field
    }
    return groupFields(
      [
        ...(isGoogle(source) ? [googleReplacementField(t, saving)] : []),
        ...(formFields[source] ?? []).map(adapt),
        ...getScheduleFields(source, t),
      ].map((field) => ({ ...field, disabled: field.disabled || saving })),
    )
  }, [discards, formFields, saving, source, t])

  const save = async (values: Record<string, unknown>) => {
    if (saving) return
    const errorKey = validateDataSourceValues(source, values)
    if (errorKey) {
      toast.error(t(errorKey))
      return
    }
    const pressed = document.activeElement
    setSaving(true)
    try {
      const prepared = prepareDataSourceValues(source, values, detail.config)
      const data: DataSourceSetRequest = {
        ...prepared,
        id,
        name: detail.name,
        source,
        refresh_freq: Number(values.refresh_freq),
        prune_freq: Number(values.prune_freq),
        timeout_secs: Number(values.timeout_secs),
        reschedule: true,
        config: (prepared.config as Record<string, unknown>) || detail.config,
      }
      const saved = await datasourceAPI.connector.set(data)
      queryClient.setQueryData(datasourceKeys.detail(id), saved)
      setSavedValues(
        // Their credentials are not kept in the form once they are stored.
        source === DataSourceKey.BIGQUERY ||
          source === DataSourceKey.BOX ||
          isGoogle(source)
          ? getDataSourceDefaultValues(source, saved)
          : values,
      )
      toast.success(t('common.saved'))
      await queryClient.invalidateQueries({ queryKey: datasourceKeys.all })
    } catch {
      toast.error(t('common.saveFailed'))
      // Disabled while saving, the form has dropped the focus: give it back
      // for another try.
      flushSync(() => setSaving(false))
      if (
        document.activeElement === document.body &&
        pressed instanceof HTMLElement
      )
        pressed.focus({ preventScroll: true })
    } finally {
      setSaving(false)
    }
  }

  return (
    <DynamicForm.Root
      id={formId}
      sections={groups.map(({ key, fields }) => ({
        key,
        id: sectionId(key),
        title: t(`datasource.sections.${key}.title`),
        description: t(`datasource.sections.${key}.description`),
        fields,
        footer:
          key === 'connection' && TESTABLE.has(source) ? (
            <ConnectionTest detail={detail} disabled={dirty || saving} />
          ) : null,
      }))}
      onSubmit={save}
      defaultValues={{
        refresh_freq: 5,
        prune_freq: 5,
        timeout_secs: 1740,
        ...getDataSourceDefaultValues(source, detail),
      }}
    >
      <SaveBar
        formId={formId}
        dock={dock}
        status={detail.status}
        linked={linked}
        savedValues={savedValues}
        saving={saving}
        onDirtyChange={onDirtyChange}
        onDiscard={() => setDiscards((count) => count + 1)}
      />
    </DynamicForm.Root>
  )
}

function ConnectionTest({
  detail,
  disabled,
}: {
  detail: IDataSource
  disabled: boolean
}) {
  const { t } = useTranslation()
  const { handleTest, isTesting } = useTestDataSource(
    detail.id,
    TEST_FAILURES[detail.source],
  )
  return (
    <div className="flex flex-wrap items-center gap-space-sm">
      <Button
        type="button"
        variant="outline"
        onClick={handleTest}
        disabled={disabled}
        loading={isTesting}
      >
        {t(
          isTesting
            ? 'datasource.restApi.testing'
            : 'datasource.restApi.testConnection',
        )}
      </Button>
      <p className="min-w-0 flex-1 basis-48 text-xs text-fg-muted">
        {t('datasource.restApi.testSavedConfig')}
      </p>
    </div>
  )
}
