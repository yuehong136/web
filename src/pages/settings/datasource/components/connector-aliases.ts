import { DataSourceKey } from '../types'

/** Other names people search a connector by, beside the one on its tile. */
const CONNECTOR_ALIASES: Partial<Record<DataSourceKey, string>> = {
  [DataSourceKey.AZURE_BLOB]: 'adls microsoft 微软 对象存储',
  [DataSourceKey.ONEDRIVE]: 'microsoft 365 office 微软 网盘',
  [DataSourceKey.S3]: 'aws amazon minio 亚马逊 对象存储',
  [DataSourceKey.R2]: 'cloudflare 对象存储',
  [DataSourceKey.GOOGLE_CLOUD_STORAGE]: 'gcs gcp 谷歌 对象存储',
  [DataSourceKey.OCI_STORAGE]: 'oci oracle 甲骨文 对象存储',
  [DataSourceKey.DROPBOX]: '网盘',
  [DataSourceKey.BOX]: '网盘',
  [DataSourceKey.SEAFILE]: '网盘',
  [DataSourceKey.WEBDAV]: 'nextcloud owncloud 坚果云 网盘',
  [DataSourceKey.SALESFORCE]: 'crm soql',
  [DataSourceKey.TEAMS]: 'microsoft 365 office 微软',
  [DataSourceKey.SHAREPOINT]: 'microsoft 365 office 微软',
  [DataSourceKey.CONFLUENCE]: 'atlassian wiki',
  [DataSourceKey.JIRA]: 'atlassian issue 工单',
  [DataSourceKey.AIRTABLE]: '多维表格',
  [DataSourceKey.DINGTALK_AI_TABLE]: 'dingtalk dingding 多维表格',
  [DataSourceKey.ZENDESK]: 'help center ticket 工单 客服',
  [DataSourceKey.BITBUCKET]: 'atlassian git',
  [DataSourceKey.BIGQUERY]: 'gcp google 谷歌 数仓',
  [DataSourceKey.MYSQL]: 'mariadb',
  [DataSourceKey.POSTGRESQL]: 'postgres pgsql',
  [DataSourceKey.MSSQL]: 'sql server sqlserver microsoft 微软',
  [DataSourceKey.REST_API]: 'http json 接口',
  [DataSourceKey.GOOGLE_DRIVE]: 'gdrive google workspace 谷歌 云端硬盘 网盘',
  [DataSourceKey.GMAIL]: 'google workspace 谷歌 邮箱 邮件',
  [DataSourceKey.OUTLOOK]: 'microsoft 365 exchange 微软 邮箱 邮件',
  [DataSourceKey.IMAP]: 'email 邮箱 邮件',
  [DataSourceKey.RSS]: 'atom feed 订阅',
  [DataSourceKey.MOODLE]: 'lms 课程',
}

const fold = (text: string) => text.normalize('NFKC').toLowerCase()

/** Every word has to turn up somewhere in the names of the connector. */
export function matchesConnector(
  query: string,
  connector: { id: DataSourceKey; name: string; description: string },
): boolean {
  const { id, name, description } = connector
  const names = fold(
    [name, id.replaceAll('_', ' '), CONNECTOR_ALIASES[id], description].join(
      ' ',
    ),
  )
  return fold(query)
    .split(/\s+/)
    .every((word) => names.includes(word))
}
