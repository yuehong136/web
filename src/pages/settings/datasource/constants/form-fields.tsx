import { FormFieldType, type FormFieldConfig, DataSourceKey } from '../types'
import { BoxAuthorization } from '../components/box-authorization'
import {
  GoogleTokenField,
  GoogleCredentialReplacement,
} from '../components/google-token-field'
import { boxTokenJSON } from './box'
import { getSeafileFormFields } from './seafile'
import { getDingTalkFormFields } from './dingtalk'
import { getS3FormFields } from './s3'
import { getConfluenceFormFields } from './confluence'
import { getBitbucketFormFields } from './bitbucket'
import {
  getGoogleCloudStorageFormFields,
  getOciStorageFormFields,
  getR2FormFields,
} from './cloud-storage'
import {
  getMSSQLFormFields,
  getMySQLFormFields,
  getPostgreSQLFormFields,
} from './rdbms'
import { getJiraFormFields } from '@/pages/settings/datasource/constants/jira'
import { getDeletionSyncFields } from '@/pages/settings/datasource/constants/sync-settings'
import { getRestApiFormFields } from './rest-api'
import { getMicrosoftFormFields } from './microsoft'
import { bigQueryFields } from './bigquery'
import { getAzureBlobFormFields } from './azure-blob'
import { getSalesforceFormFields } from './salesforce'
import { getSharePointFormFields, getSlackFormFields } from './collaboration'

export function googleReplacementField(
  t: (key: string) => string,
  disabled = false,
): FormFieldConfig {
  return {
    label: t('datasource.google.label'),
    name: 'googleReplace',
    type: FormFieldType.Checkbox,
    showWhen: { field: 'credentials_configured', value: true },
    render: ({ value, onChange }) => (
      <GoogleCredentialReplacement
        value={value}
        onChange={onChange}
        disabled={disabled}
      />
    ),
  }
}

export function googleTokenField(
  t: (key: string) => string,
  source: DataSourceKey.GMAIL | DataSourceKey.GOOGLE_DRIVE,
  disabled = false,
  /** A new one empties what has been chosen for an authorization. */
  attempt = 0,
): FormFieldConfig {
  return {
    label: t('datasource.google.label'),
    name: 'config.credentials.google_tokens',
    showWhen: { field: 'googleReplace', value: true },
    type: FormFieldType.Password,
    required: true,
    tooltip: t(
      source === DataSourceKey.GMAIL
        ? 'datasource.gmailTokenTip'
        : 'datasource.google_driveTokenTip',
    ),
    render: ({ value, onChange }) => (
      <GoogleTokenField
        key={`${source}:${attempt}`}
        value={value}
        onChange={onChange}
        source={source}
        disabled={disabled}
      />
    ),
  }
}

export function boxAuthorizationField(
  t: (key: string) => string,
  editing = false,
  disabled = false,
  /** A new one empties what has been typed for an authorization. */
  attempt = 0,
): FormFieldConfig {
  return {
    label: t('datasource.boxOAuthConfiguration'),
    name: 'config.credentials.box_tokens',
    type: FormFieldType.Password,
    required: !editing,
    validate: (value) =>
      !value || !!boxTokenJSON(value) || 'datasource.box.invalid',
    render: ({ value, onChange }) => (
      <BoxAuthorization
        key={attempt}
        value={value}
        onChange={onChange}
        disabled={disabled}
        editing={editing}
      />
    ),
  }
}

/**
 * 基础表单字段（所有数据源共用）
 */
export const getBaseFormFields = (
  t: (key: string) => string,
): FormFieldConfig[] => [
  {
    label: 'Id',
    name: 'id',
    type: FormFieldType.Text,
    required: false,
    hidden: true,
  },
  {
    label: t('common.name'),
    name: 'name',
    type: FormFieldType.Text,
    required: true,
  },
  {
    label: 'Source',
    name: 'source',
    type: FormFieldType.Select,
    required: true,
    hidden: true,
    options: Object.values(DataSourceKey).map((key) => ({
      label: key,
      value: key,
    })),
  },
]

/**
 * 获取各数据源的表单字段配置
 */
const getSourceFormFields = (
  t: (key: string) => string,
): Record<DataSourceKey, FormFieldConfig[]> => ({
  [DataSourceKey.BIGQUERY]: bigQueryFields(t),
  [DataSourceKey.AZURE_BLOB]: getAzureBlobFormFields(t),
  [DataSourceKey.SALESFORCE]: getSalesforceFormFields(t),
  [DataSourceKey.OUTLOOK]: getMicrosoftFormFields(DataSourceKey.OUTLOOK, t),
  [DataSourceKey.TEAMS]: getMicrosoftFormFields(DataSourceKey.TEAMS, t),
  [DataSourceKey.ONEDRIVE]: getMicrosoftFormFields(DataSourceKey.ONEDRIVE, t),
  [DataSourceKey.REST_API]: getRestApiFormFields(t),
  [DataSourceKey.SHAREPOINT]: getSharePointFormFields(t),
  [DataSourceKey.SLACK]: getSlackFormFields(t),
  [DataSourceKey.DINGTALK_AI_TABLE]: getDingTalkFormFields(t),
  [DataSourceKey.SEAFILE]: getSeafileFormFields(t),
  [DataSourceKey.S3]: getS3FormFields(t),
  [DataSourceKey.R2]: getR2FormFields(t),
  [DataSourceKey.GOOGLE_CLOUD_STORAGE]: getGoogleCloudStorageFormFields(t),
  [DataSourceKey.OCI_STORAGE]: getOciStorageFormFields(t),
  [DataSourceKey.DROPBOX]: [
    {
      label: t('datasource.connectorFields.accessToken'),
      name: 'config.credentials.dropbox_access_token',
      type: FormFieldType.Password,
      required: true,
      tooltip: t('datasource.dropboxAccessTokenTip'),
    },
    {
      label: t('datasource.connectorFields.batchSize'),
      name: 'config.batch_size',
      type: FormFieldType.Number,
      required: false,
      placeholder: '2',
    },
  ],
  [DataSourceKey.BOX]: [
    boxAuthorizationField(t),
    {
      label: t('datasource.box.folder'),
      name: 'config.folder_id',
      type: FormFieldType.Text,
      required: false,
      placeholder: '0',
    },
  ],
  [DataSourceKey.WEBDAV]: [
    {
      label: t('datasource.connectorFields.webdavServerUrl'),
      name: 'config.base_url',
      type: FormFieldType.Text,
      required: true,
      placeholder: 'https://webdav.example.com',
    },
    {
      label: t('datasource.fieldUsername'),
      name: 'config.credentials.username',
      type: FormFieldType.Text,
      required: true,
    },
    {
      label: t('datasource.fieldPassword'),
      name: 'config.credentials.password',
      type: FormFieldType.Password,
      required: true,
    },
    {
      label: t('datasource.connectorFields.remotePath'),
      name: 'config.remote_path',
      type: FormFieldType.Text,
      required: false,
      placeholder: '/',
      tooltip: t('datasource.webdavRemotePathTip'),
    },
  ],
  [DataSourceKey.NOTION]: [
    {
      label: t('datasource.connectorFields.notionToken'),
      name: 'config.credentials.notion_integration_token',
      type: FormFieldType.Password,
      required: true,
    },
    {
      label: t('datasource.connectorFields.rootPageId'),
      name: 'config.root_page_id',
      type: FormFieldType.Text,
      required: false,
    },
  ],
  [DataSourceKey.CONFLUENCE]: getConfluenceFormFields(t),
  [DataSourceKey.JIRA]: getJiraFormFields(t),
  [DataSourceKey.ASANA]: [
    {
      label: t('datasource.connectorFields.apiToken'),
      name: 'config.credentials.asana_api_token_secret',
      type: FormFieldType.Password,
      required: true,
    },
    {
      label: t('datasource.connectorFields.workspaceId'),
      name: 'config.asana_workspace_id',
      type: FormFieldType.Text,
      required: true,
    },
    {
      label: t('datasource.connectorFields.projectIds'),
      name: 'config.asana_project_ids',
      type: FormFieldType.Text,
      required: false,
    },
    {
      label: t('datasource.connectorFields.teamId'),
      name: 'config.asana_team_id',
      type: FormFieldType.Text,
      required: false,
    },
  ],
  [DataSourceKey.AIRTABLE]: [
    {
      label: t('datasource.connectorFields.accessToken'),
      name: 'config.credentials.airtable_access_token',
      type: FormFieldType.Password,
      required: true,
    },
    {
      label: t('datasource.connectorFields.baseId'),
      name: 'config.base_id',
      type: FormFieldType.Text,
      required: true,
    },
    {
      label: t('datasource.connectorFields.tableNameOrId'),
      name: 'config.table_name_or_id',
      type: FormFieldType.Text,
      required: true,
    },
  ],
  [DataSourceKey.ZENDESK]: [
    {
      label: t('datasource.connectorFields.zendeskDomain'),
      name: 'config.credentials.zendesk_subdomain',
      type: FormFieldType.Text,
      required: true,
    },
    {
      label: t('datasource.connectorFields.zendeskEmail'),
      name: 'config.credentials.zendesk_email',
      type: FormFieldType.Text,
      required: true,
    },
    {
      label: t('datasource.connectorFields.zendeskToken'),
      name: 'config.credentials.zendesk_token',
      type: FormFieldType.Password,
      required: true,
    },
    {
      label: t('datasource.connectorFields.content'),
      name: 'config.zendesk_content_type',
      tooltip: t('datasource.zendeskDeletionLimit'),
      type: FormFieldType.Segmented,
      required: true,
      options: [
        { label: t('datasource.connectorFields.articles'), value: 'articles' },
        { label: t('datasource.connectorFields.tickets'), value: 'tickets' },
      ],
    },
  ],
  [DataSourceKey.GITHUB]: [
    {
      label: t('datasource.connectorFields.repositoryOwner'),
      name: 'config.repository_owner',
      type: FormFieldType.Text,
      required: true,
    },
    {
      label: t('datasource.connectorFields.repositoryName'),
      name: 'config.repository_name',
      type: FormFieldType.Text,
      required: true,
    },
    {
      label: t('datasource.connectorFields.githubAccessToken'),
      name: 'config.credentials.github_access_token',
      type: FormFieldType.Password,
      required: true,
    },
    {
      label: t('datasource.connectorFields.includePullRequests'),
      name: 'config.include_pull_requests',
      type: FormFieldType.Checkbox,
      required: false,
      defaultValue: true,
    },
    {
      label: t('datasource.connectorFields.includeIssues'),
      name: 'config.include_issues',
      type: FormFieldType.Checkbox,
      required: false,
      defaultValue: true,
    },
  ],
  [DataSourceKey.GITLAB]: [
    {
      label: t('datasource.connectorFields.projectOwner'),
      name: 'config.project_owner',
      type: FormFieldType.Text,
      required: true,
    },
    {
      label: t('datasource.connectorFields.projectName'),
      name: 'config.project_name',
      type: FormFieldType.Text,
      required: true,
    },
    {
      label: t('datasource.connectorFields.gitlabPersonalToken'),
      name: 'config.credentials.gitlab_access_token',
      type: FormFieldType.Password,
      required: true,
    },
    {
      label: t('datasource.connectorFields.gitlabUrl'),
      name: 'config.gitlab_url',
      type: FormFieldType.Text,
      required: true,
      placeholder: 'https://gitlab.com',
    },
    {
      label: t('datasource.connectorFields.includeMergeRequests'),
      name: 'config.include_mrs',
      type: FormFieldType.Checkbox,
      required: false,
      defaultValue: true,
    },
    {
      label: t('datasource.connectorFields.includeIssues'),
      name: 'config.include_issues',
      type: FormFieldType.Checkbox,
      required: false,
      defaultValue: true,
    },
    {
      label: t('datasource.connectorFields.includeCodeFiles'),
      name: 'config.include_code_files',
      type: FormFieldType.Checkbox,
      required: false,
      defaultValue: true,
    },
  ],
  [DataSourceKey.BITBUCKET]: getBitbucketFormFields(t),
  [DataSourceKey.MYSQL]: getMySQLFormFields(t),
  [DataSourceKey.POSTGRESQL]: getPostgreSQLFormFields(t),
  [DataSourceKey.MSSQL]: getMSSQLFormFields(t),
  [DataSourceKey.GOOGLE_DRIVE]: [
    {
      label: t('datasource.connectorFields.primaryAdminEmail'),
      name: 'config.credentials.google_primary_admin',
      showWhen: { field: 'googleReplace', value: true },
      type: FormFieldType.Text,
      required: true,
      placeholder: 'admin@example.com',
      tooltip: t('datasource.google_drivePrimaryAdminTip'),
    },
    googleTokenField(t, DataSourceKey.GOOGLE_DRIVE),
    {
      label: t('datasource.connectorFields.myDriveEmails'),
      name: 'config.my_drive_emails',
      type: FormFieldType.Text,
      required: false,
      placeholder: 'user1@example.com,user2@example.com',
      tooltip: t('datasource.google_driveMyDriveEmailsTip'),
    },
    {
      label: t('datasource.connectorFields.sharedFolderUrls'),
      name: 'config.shared_folder_urls',
      type: FormFieldType.Textarea,
      required: false,
      placeholder: 'https://drive.google.com/drive/folders/XXXXX',
      tooltip: t('datasource.google_driveSharedFoldersTip'),
    },
    {
      label: '',
      name: 'config.credentials.authentication_method',
      type: FormFieldType.Text,
      required: false,
      hidden: true,
      defaultValue: 'uploaded',
    },
  ],
  [DataSourceKey.GMAIL]: [
    {
      label: t('datasource.connectorFields.primaryAdminEmail'),
      name: 'config.credentials.google_primary_admin',
      showWhen: { field: 'googleReplace', value: true },
      type: FormFieldType.Text,
      required: true,
      placeholder: 'admin@example.com',
      tooltip: t('datasource.gmailPrimaryAdminTip'),
    },
    googleTokenField(t, DataSourceKey.GMAIL),
    {
      label: '',
      name: 'config.credentials.authentication_method',
      type: FormFieldType.Text,
      required: false,
      hidden: true,
      defaultValue: 'uploaded',
    },
  ],
  [DataSourceKey.DISCORD]: [
    {
      label: t('datasource.connectorFields.discordBotToken'),
      name: 'config.credentials.discord_bot_token',
      type: FormFieldType.Password,
      required: true,
    },
    {
      label: t('datasource.connectorFields.serverIds'),
      name: 'config.server_ids',
      type: FormFieldType.Tag,
      required: false,
    },
    {
      label: t('datasource.connectorFields.channels'),
      name: 'config.channels',
      type: FormFieldType.Tag,
      required: false,
    },
  ],
  [DataSourceKey.MOODLE]: [
    {
      label: t('datasource.connectorFields.moodleUrl'),
      name: 'config.moodle_url',
      type: FormFieldType.Text,
      required: true,
      placeholder: 'https://moodle.example.com',
    },
    {
      label: t('datasource.connectorFields.apiToken'),
      name: 'config.credentials.moodle_token',
      type: FormFieldType.Password,
      required: true,
    },
  ],
  [DataSourceKey.RSS]: [
    {
      label: t('datasource.rssFeedUrl'),
      name: 'config.feed_url',
      type: FormFieldType.Text,
      required: true,
      placeholder: 'https://example.com/feed.xml',
    },
    {
      label: t('datasource.rssBatchSize'),
      name: 'config.batch_size',
      type: FormFieldType.Number,
    },
  ],
  [DataSourceKey.IMAP]: [
    {
      label: t('datasource.fieldUsername'),
      name: 'config.credentials.imap_username',
      type: FormFieldType.Text,
      required: true,
    },
    {
      label: t('datasource.fieldPassword'),
      name: 'config.credentials.imap_password',
      type: FormFieldType.Password,
      required: true,
    },
    {
      label: t('datasource.fieldHost'),
      name: 'config.imap_host',
      type: FormFieldType.Text,
      required: true,
    },
    {
      label: t('datasource.fieldPort'),
      name: 'config.imap_port',
      type: FormFieldType.Number,
      required: true,
    },
    {
      label: t('datasource.connectorFields.mailboxes'),
      name: 'config.imap_mailbox',
      type: FormFieldType.Tag,
      splitCommas: false,
      required: false,
    },
    {
      label: t('datasource.connectorFields.pollRange'),
      name: 'config.poll_range',
      type: FormFieldType.Number,
      required: false,
    },
  ],
})

/** Shared configuration used by both create and detail forms. */
export function getDataSourceFormFields(
  t: (key: string) => string,
): Record<DataSourceKey, FormFieldConfig[]> {
  const fields = getSourceFormFields(t)
  for (const source of Object.values(DataSourceKey)) {
    fields[source] = [...fields[source], ...getDeletionSyncFields(source, t)]
  }
  return fields
}
