import { DataSourceKey, FormFieldType, type FormFieldConfig } from '../types'

export const bigQueryDefaults = {
  source: DataSourceKey.BIGQUERY,
  name: '',
  config: {
    project_id: '',
    location: '',
    dataset_id: '',
    table_id: '',
    query: '',
    credentials: { service_account_json: '' },
    content_columns: '',
    metadata_columns: '',
    id_column: '',
    timestamp_column: '',
    maximum_bytes_billed: 1073741824,
    job_timeout_ms: 300000,
    page_size: 1000,
    batch_size: 100,
    use_query_cache: true,
  },
}

function validServiceKey(value: unknown) {
  if (!value) return true
  try {
    const key = JSON.parse(String(value))
    if (
      key?.type === 'service_account' &&
      key.token_uri === 'https://oauth2.googleapis.com/token' &&
      (key.universe_domain === undefined ||
        key.universe_domain === 'googleapis.com') &&
      ['client_email', 'private_key'].every(
        (k) => typeof key[k] === 'string' && key[k].trim(),
      )
    )
      return true
  } catch {
    // Never include any part of the key in the validation message.
  }
  return 'datasource.bigQuery.keyError'
}

export function bigQueryFields(t: (key: string) => string): FormFieldConfig[] {
  const label = (key: string) => t('datasource.bigQuery.' + key)
  const advanced = { field: 'bigQueryAdvanced', value: true }
  const numberField = (key: string, expanded = true): FormFieldConfig => ({
    name: 'config.' + key,
    label: label(key),
    type: FormFieldType.Number,
    step: 1,
    showWhen: expanded ? advanced : undefined,
    required: true,
    validate: (value) =>
      (typeof value === 'number' && Number.isSafeInteger(value) && value > 0) ||
      'datasource.bigQuery.positive',
  })
  const table = { field: 'bigQueryMode', value: 'table' }
  return [
    {
      name: 'config.project_id',
      label: label('project'),
      type: FormFieldType.Text,
      required: true,
      placeholder: 'my-project',
    },
    {
      name: 'config.credentials.service_account_json',
      label: label('key'),
      type: FormFieldType.Password,
      required: true,
      validate: validServiceKey,
      placeholder: label('paste'),
    },
    {
      name: 'bigQueryMode',
      label: label('mode'),
      type: FormFieldType.Segmented,
      options: [
        { value: 'table', label: label('table') },
        { value: 'sql', label: 'GoogleSQL' },
      ],
    },
    {
      name: 'config.dataset_id',
      label: label('dataset'),
      type: FormFieldType.Text,
      required: true,
      placeholder: 'analytics',
      showWhen: table,
    },
    {
      name: 'config.table_id',
      label: label('tableId'),
      type: FormFieldType.Text,
      required: true,
      placeholder: 'documents',
      showWhen: table,
    },
    {
      name: 'config.query',
      label: t('datasource.fieldSqlQuery'),
      type: FormFieldType.Textarea,
      required: true,
      showWhen: { field: 'bigQueryMode', value: 'sql' },
      placeholder:
        'SELECT id, title, body FROM `my-project.analytics.documents`',
    },
    {
      name: 'config.content_columns',
      label: t('datasource.fieldContentColumns'),
      type: FormFieldType.Text,
      required: true,
      placeholder: 'title, body',
      tooltip: label('contentTip'),
      validate: (value) =>
        String(value)
          .split(',')
          .every((name) => name.trim()) || 'datasource.bigQuery.columnsError',
    },
    {
      name: 'config.location',
      label: label('location'),
      type: FormFieldType.Text,
      placeholder: 'US, EU, asia-east1',
    },
    {
      ...numberField('maximum_bytes_billed', false),
      tooltip: label('budgetTip'),
    },
    {
      name: 'bigQueryAdvanced',
      label: label('advanced'),
      type: FormFieldType.Checkbox,
    },
    {
      name: 'config.metadata_columns',
      label: t('datasource.fieldMetadataColumns'),
      type: FormFieldType.Text,
      placeholder: 'category, author',
      showWhen: advanced,
    },
    {
      name: 'config.id_column',
      label: t('datasource.fieldIdColumn'),
      type: FormFieldType.Text,
      placeholder: 'id',
      showWhen: advanced,
      tooltip: label('idTip'),
    },
    {
      name: 'config.timestamp_column',
      label: t('datasource.fieldTimestampColumn'),
      type: FormFieldType.Text,
      placeholder: 'updated_at',
      showWhen: advanced,
      tooltip: label('timeTip'),
    },
    numberField('job_timeout_ms'),
    numberField('page_size'),
    numberField('batch_size'),
    {
      name: 'config.use_query_cache',
      label: label('cache'),
      type: FormFieldType.Checkbox,
      showWhen: advanced,
    },
  ]
}

export function prepareBigQueryConfig(
  config: Record<string, unknown>,
  mode: unknown,
) {
  const result = { ...config }
  if (mode === 'sql') {
    delete result.dataset_id
    delete result.table_id
  } else delete result.query
  for (const [k, v] of Object.entries(result))
    if (typeof v === 'string') result[k] = v.trim()
  if (
    !(
      config.credentials as { service_account_json?: string }
    )?.service_account_json?.trim()
  )
    delete result.credentials
  return result
}
