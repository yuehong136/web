import { expect, it } from 'vitest'
import { loadLocaleResource } from '../locale-registry'

it.each(['en-US', 'zh-CN', 'ko-KR'] as const)(
  'uses readable addresses for model providers and data sources in %s',
  async (locale) => {
    const labels = await loadLocaleResource(locale, ['settings', 'datasource'])
    const address = locale === 'zh-CN' ? '基础 URL' : 'Base URL'
    expect(labels).toHaveProperty('settings.models.form.baseUrl', address)
    expect(labels).toHaveProperty('datasource.restApi.url', address)
    expect(labels).toHaveProperty('datasource.jiraBaseUrl', `Jira ${address}`)
    expect(labels).toHaveProperty(
      'datasource.confluenceWikiBaseTip',
      expect.stringMatching(/base URL|基础 URL/i),
    )
  },
)
