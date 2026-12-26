import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { installFloatingDom } from '@/components/ui/__tests__/helpers/floating-dom'
import {
  byRole,
  createReactHarness,
} from '@/components/ui/__tests__/helpers/react-harness'
import { setProductLanguage } from '@/locales/i18n'
import type { KnowledgeBase } from '@/types/api'
import type { SearchConfig } from '@/types/search'
import { DEFAULT_SEARCH_CONFIG } from '../../../constants'
import SearchSettingsFields from '../SearchSettingsSheet'

vi.mock('@/api/llm', () => ({ llmAPI: { list: async () => ({}) } }))
vi.mock('@/api/knowledge-metadata', () => ({
  knowledgeMetadataAPI: { getKeys: async () => ['author'] },
}))

const library = {
  id: 'library',
  name: 'Library',
  metadata_settings: [{ key: 'author' }],
} as KnowledgeBase

const { render, cleanup } = createReactHarness()
let restoreDom: () => void
beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  restoreDom = installFloatingDom()
  await setProductLanguage('en-US')
})
afterEach(async () => {
  await cleanup()
  restoreDom()
  vi.unstubAllGlobals()
})

const names = async (config: Partial<SearchConfig>) => {
  await render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <SearchSettingsFields
          open
          name="Library search"
          knowledgeBases={[library]}
          config={
            {
              ...DEFAULT_SEARCH_CONFIG,
              kb_ids: [library.id],
              ...config,
            } as SearchConfig
          }
          onConfigChange={vi.fn()}
          onBasicInfoChange={vi.fn()}
        />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return byRole('combobox').map((box) => box.getAttribute('aria-label'))
}

it('names every select box after its setting, not after the chosen value', async () => {
  expect(
    await names({
      summary: true,
      use_rerank: true,
      reference_metadata: { include: true, fields: [] },
      meta_data_filter: {
        method: 'manual',
        logic: 'and',
        manual: [
          { key: 'author', op: 'is', value: 'Ada' },
          { key: 'author', op: 'is', value: 'Grace' },
        ],
        semi_auto: [],
      },
    }),
  ).toEqual([
    'Knowledge bases',
    'Include document metadata',
    'Metadata filter',
    'Condition logic:',
    'Select field',
    'Select operator',
    'Select field',
    'Select operator',
    'Chat model',
    'Generation preset',
    'Cross-language retrieval',
    'Rerank model',
  ])
})
