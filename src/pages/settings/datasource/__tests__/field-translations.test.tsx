import { afterEach, expect, it } from 'vitest'
import i18n, { changeLanguage } from '@/locales/i18n'
import { getDataSourceFormFields } from '../constants/form-fields'
import { DataSourceKey } from '../types'

afterEach(async () => {
  await changeLanguage('en-US')
})

it('uses localized labels in the shared field definitions and their options', () => {
  const fields = getDataSourceFormFields((key) => `localized:${key}`)
  for (const [source, definitions] of Object.entries(fields)) {
    for (const field of definitions) {
      const context = `${source}.${field.name}`
      if (!field.hidden && field.label) {
        expect(field.label, context).toMatch(/^localized:/)
      }
      for (const { label, value } of field.options ?? []) {
        // Product names and HTTP methods are also their protocol identifiers.
        if (['GoogleSQL', 'Amazon S3', 'MinIO', 'GET', 'POST'].includes(label))
          continue
        expect(label, `${context}=${value}`).toMatch(/^localized:/)
      }
    }
  }
})

it.each([
  ['en-US', 'Bucket Name', 'Repository Slugs', 'Access Key'],
  ['zh-CN', '存储桶名称', '仓库标识', '访问密钥'],
  ['ko-KR', '버킷 이름', '저장소 슬러그', '액세스 키'],
] as const)(
  'keeps connector keys and option values stable in %s',
  async (language, bucket, slugs, access) => {
    await changeLanguage(language)
    const fields = getDataSourceFormFields((key) => i18n.t(key))
    for (const source of [
      DataSourceKey.S3,
      DataSourceKey.R2,
      DataSourceKey.GOOGLE_CLOUD_STORAGE,
      DataSourceKey.OCI_STORAGE,
    ]) {
      expect(
        fields[source].find((field) => field.name === 'config.bucket_name')
          ?.label,
      ).toBe(bucket)
    }
    expect(fields[DataSourceKey.BITBUCKET]).toContainEqual(
      expect.objectContaining({
        name: 'config.repository_slugs',
        label: slugs,
        showWhen: { field: 'config.index_mode', value: 'repositories' },
      }),
    )
    const auth = fields[DataSourceKey.S3].find(
      (field) => field.name === 'config.credentials.authentication_method',
    )
    expect(auth?.options?.map((item) => item.value)).toEqual([
      'access_key',
      'iam_role_arn',
    ])
    expect(auth?.options?.[0].label).toBe(access)
    for (const field of Object.values(fields).flat()) {
      for (const label of [
        field.label,
        ...(field.options ?? []).map((o) => o.label),
      ]) {
        expect(label).not.toMatch(/^(?:datasource|common)\./)
      }
    }
  },
)
