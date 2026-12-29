import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { RerankModelSelector } from '@/components/knowledge/RerankModelSelector'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { installFloatingDom } from '@/components/ui/__tests__/helpers/floating-dom'
import {
  byRole,
  press,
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

const names = async (config: Partial<SearchConfig>, update = vi.fn()) => {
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
          onConfigChange={update}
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

it('requires a rerank model only inside the enabled search setting', async () => {
  expect(await names({ use_rerank: false })).not.toContain('Rerank model')
  await names({ use_rerank: true, rerank_id: '' })
  const picker = () =>
    byRole('combobox').find(
      (box) => box.getAttribute('aria-label') === 'Rerank model',
    )!
  expect(picker().getAttribute('aria-required')).toBe('true')
  expect(picker().textContent).not.toContain('No reranking')
  await render(
    <RerankModelSelector
      models={[]}
      selectedModelId={null}
      onSelect={vi.fn()}
      requiredMessage="Choose a model"
    />,
  )
  expect(picker().getAttribute('aria-invalid')).toBe('true')
  expect(
    document.getElementById(picker().getAttribute('aria-describedby')!)
      ?.textContent,
  ).toBe('Choose a model')
  await render(
    <RerankModelSelector
      models={[]}
      selectedModelId={null}
      onSelect={vi.fn()}
    />,
  )
  expect(picker().hasAttribute('aria-required')).toBe(false)
  expect(picker().textContent).toContain('No reranking')
})

it.each([{ loading: true }, { error: 'Unavailable' }, {}])(
  'preserves a saved selector even without a readable catalogue %o',
  async (state) => {
    const onSelect = vi.fn()
    await render(
      <RerankModelSelector
        {...state}
        models={[]}
        selectedModelId="prior@instance"
        onSelect={onSelect}
        requiredMessage="Choose a model"
      />,
    )
    const picker = byRole('combobox')[0]
    expect(picker.getAttribute('aria-required')).toBe('true')
    expect(picker.hasAttribute('aria-invalid')).toBe(false)
    expect(document.body.textContent).not.toContain('Choose a model')
    expect(onSelect).not.toHaveBeenCalled()
  },
)

it('retains a zero behind a disabled control when only follow-up questions are enabled', async () => {
  const update = vi.fn()
  const settings = {
    temperature: 0,
    temperature_enabled: false,
    frequency_penalty: -1,
  }
  const config = {
    summary: false,
    related_search: true,
    llm_setting: settings,
    chat_id: 'a'.repeat(32),
  }
  expect(await names(config, update)).toContain('Generation preset')
  const toggle = byRole('switch').find(
    (button) => button.getAttribute('aria-label') === 'Temperature',
  )!
  expect(toggle.getAttribute('aria-checked')).toBe('false')
  toggle.focus()
  expect(document.activeElement).toBe(toggle)
  await press('Enter', toggle)
  expect(update).toHaveBeenLastCalledWith({
    llm_setting: { ...settings, temperature_enabled: true },
  })
  const clear = Array.from(document.querySelectorAll('button')).find(
    (button) => button.textContent === 'Use default model',
  )!
  clear.focus()
  await press('Enter', clear)
  expect(update).toHaveBeenLastCalledWith({ chat_id: '' })
})
