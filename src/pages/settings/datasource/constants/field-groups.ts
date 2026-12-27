import type { FormFieldConfig } from '../types'

/** What the settings of a source are about, in reading order. */
export type FieldGroup = 'connection' | 'scope' | 'schedule'

export const FIELD_GROUPS: readonly FieldGroup[] = [
  'connection',
  'scope',
  'schedule',
]

const SCHEDULE = [
  'refresh_freq',
  'config.sync_deleted_files',
  'prune_freq',
  'timeout_secs',
]

// Where the source is and who signs in, besides everything under
// `config.credentials`. What is not listed says what to sync.
const CONNECTION = new Set([
  'name',
  'jiraAuthMode',
  'googleReplace',
  ...[
    'api_version',
    'asana_workspace_id',
    'auth_config.header_name',
    'auth_mode',
    'auth_type',
    'base_url',
    'bucket_type',
    'database',
    'feed_url',
    'gitlab_url',
    'host',
    'imap_host',
    'imap_port',
    'is_cloud',
    'location',
    'method',
    'moodle_url',
    'operator_id',
    'port',
    'project_id',
    'query_params',
    'request_body',
    'scoped_token',
    'seafile_url',
    'url',
    'wiki_base',
  ].map((name) => `config.${name}`),
])

// The Azure container comes with the credentials but says what is read.
const SCOPE = new Set(['config.credentials.container_name'])

export function fieldGroup(name: string): FieldGroup {
  if (SCHEDULE.includes(name)) return 'schedule'
  if (SCOPE.has(name)) return 'scope'
  return CONNECTION.has(name) || name.startsWith('config.credentials.')
    ? 'connection'
    : 'scope'
}

/** The fields of each group in their own order; the schedule has a fixed one. */
export function groupFields(fields: FormFieldConfig[]) {
  const order = (field: FormFieldConfig) => SCHEDULE.indexOf(field.name)
  return FIELD_GROUPS.map((key) => ({
    key,
    fields: fields
      .filter((field) => fieldGroup(field.name) === key)
      .sort((a, b) => order(a) - order(b)),
  }))
}
