import { describe, expect, it } from 'vitest'
import type { CatalogModel } from '@/api/llm-provider-types'
import {
  capabilityCounts,
  catalogCapabilities,
  normalizeCatalogText,
  providerNames,
  searchCatalog,
  withCapabilities,
} from '../model-catalog-search'

const offer = (provider_name: string, model_name: string, region = '') => ({
  provider_name,
  region,
  model_name,
  model_types: ['chat'] as [string, ...string[]],
  context_length: 1,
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

  it('matches capability names in the interface language', () => {
    const named = (capability: string) =>
      ({ chat: '对话', embedding: '向量嵌入' })[capability] ?? capability
    expect(
      searchCatalog(catalog, '向量', named).map((match) => match.row.name),
    ).toEqual([])
    expect(
      searchCatalog(catalog, '对话 sol', named).map((match) => match.row.name),
    ).toEqual(['gpt-6.2-sol'])
  })

  it('lists capabilities in the provider page order, tool calling last', () => {
    expect(
      catalogCapabilities(['image2text', 'chat', 'custom', 'LLM'], true),
    ).toEqual(['chat', 'image2text', 'tools', 'custom'])
    expect(catalogCapabilities(['TEXT EMBEDDING'])).toEqual(['embedding'])
    expect(
      catalogCapabilities(['video_generation', 'image_generation'], true),
    ).toEqual(['image_generation', 'video_generation', 'tools'])
  })

  it('counts capabilities and keeps rows with every selected one', () => {
    const rows: { row: CatalogModel }[] = [
      { ...row('a'), model_types: ['chat', 'image2text'] },
      { ...row('b'), is_tools: true },
      { ...row('c'), model_types: ['embedding'] },
    ].map((item) => ({ row: item }))
    expect([...capabilityCounts(rows)]).toEqual([
      ['chat', 2],
      ['embedding', 1],
      ['image2text', 1],
      ['tools', 1],
    ])
    const kept = (selected: string[]) =>
      withCapabilities(rows, selected).map((match) => match.row.name)
    expect(kept([])).toEqual(['a', 'b', 'c'])
    expect(kept(['chat'])).toEqual(['a', 'b'])
    expect(kept(['chat', 'tools'])).toEqual(['b'])
    expect(kept(['chat', 'embedding'])).toEqual([])
  })

  it('lists each provider once, in catalog order', () => {
    expect(providerNames(catalog[2])).toEqual(['ZHIPU-AI', 'SILICONFLOW'])
    expect(providerNames(row('custom'))).toEqual([])
  })
})
