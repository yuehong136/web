import type { TFunction } from 'i18next'
import {
  FormFieldType,
  type DataSourceKey,
  type FormFieldConfig,
} from '../types'
import { deletionSyncSources } from '../constants/sync-settings'

export function getScheduleFields(
  source: DataSourceKey,
  t: TFunction,
): FormFieldConfig[] {
  return [
    { name: 'refresh_freq', label: t('datasource.refreshMinutes'), minimum: 0 },
    ...(deletionSyncSources.has(source)
      ? [
          {
            name: 'prune_freq',
            label: t('datasource.pruneMinutes'),
            minimum: 0,
          },
        ]
      : []),
    { name: 'timeout_secs', label: t('datasource.timeoutSeconds'), minimum: 1 },
  ].map(({ name, label, minimum }) => ({
    name,
    label,
    required: true,
    type: FormFieldType.Number,
    step: 1,
    ...(name === 'prune_freq'
      ? { showWhen: { field: 'config.sync_deleted_files', value: true } }
      : {}),
    validate: (value: unknown) =>
      (typeof value === 'number' &&
        Number.isInteger(value) &&
        value >= minimum) ||
      t('datasource.scheduleInteger', { minimum }),
  }))
}
