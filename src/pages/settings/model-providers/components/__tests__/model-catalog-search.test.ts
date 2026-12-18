import { describe, expect, it } from 'vitest'
import type { CatalogModel } from '@/api/llm-provider-types'
import {
  normalizeCatalogText,
  providerNames,
  searchCatalog,
} from '../model-catalog-search'

const offer = (provider_name: string, model_name: string, region = '') => ({
  provider_name,
  region,
  model_name,
  model_types: ['chat'] as [string, ...string[]],
  max_tokens: 1,
  is_tools: false,
})
const row = (
  name: string,
  providers: ReturnType<typeof offer>[] = [],
  alias: string[] = [],
): CatalogModel => ({
  name,
  alias,
  model_types: ['chat'],
  providers,
})
const catalog = [
  row('gpt-6.2-astra', [offer('OpenAI', 'gpt-6.2-astra')]),
  row('gpt-6.2-sol', [offer('OpenAI', 'gpt-6.2-sol')]),
  row(
    'glm-5.3',
    [
      offer('ZHIPU-AI', 'glm-5.3'),
      offer('SILICONFLOW', 'zai-org/GLM-5.3', 'cn'),
      offer('SILICONFLOW', 'zai-org/GLM-5.3', 'intl'),
    ],
    ['zai-org/GLM-5.3'],
  ),
  row('gpt-6.2'),
  row('text-embedding-3-large', [offer('OpenAI', 'text-embedding-3-large')]),
]
const names = (query: string) =>
  searchCatalog(catalog, query).map((match) => match.row.name)

describe('model catalog search', () => {
  it('ignores case, width and punctuation the way Dify normalizes model names', () => {
    expect(normalizeCatalogText('GPT-6.2 Sol')).toBe('gpt62sol')
    expect(normalizeCatalogText('ＧＰＴ－６')).toBe('gpt6')
    for (const query of ['gpt-6.2', 'GPT 6.2', 'gpt62', 'gpt_6.2'])
      expect(names(query), query).toEqual([
        'gpt-6.2',
        'gpt-6.2-astra',
        'gpt-6.2-sol',
      ])
  })

  it('requires every term somewhere in a spelling, provider or type', () => {
    expect(names('sol 6.2')).toEqual(['gpt-6.2-sol'])
    expect(names('openai 6.2')).toEqual(['gpt-6.2-astra', 'gpt-6.2-sol'])
    expect(names('siliconflow')).toEqual(['glm-5.3'])
    expect(names('embedding openai')).toEqual(['text-embedding-3-large'])
    expect(names('gpt 7')).toEqual([])
  })

  it('ranks the exact spelling, then prefixes, and keeps catalog order otherwise', () => {
    expect(names('gpt-6.2-sol')).toEqual(['gpt-6.2-sol'])
    expect(names('6.2')).toEqual(['gpt-6.2-astra', 'gpt-6.2-sol', 'gpt-6.2'])
    expect(names('')).toEqual(catalog.map((item) => item.name))
  })

  it('names the provider spelling that matched when the row name does not', () => {
    expect(searchCatalog(catalog, 'zai-org/glm')).toEqual([
      { row: catalog[2], spelling: 'zai-org/GLM-5.3' },
    ])
    expect(searchCatalog(catalog, 'glm-5.3')).toEqual([
      { row: catalog[2], spelling: undefined },
    ])
  })

  it('lists each provider once, in catalog order', () => {
    expect(providerNames(catalog[2])).toEqual(['ZHIPU-AI', 'SILICONFLOW'])
    expect(providerNames(row('custom'))).toEqual([])
  })
})
