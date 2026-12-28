import { llmAPI } from '@/api/llm'
import { act, Profiler, StrictMode } from 'react'
import { knowledgeDetailQueryOptions } from '@/hooks/use-knowledge-request'
import { createRoot, type Root } from 'react-dom/client'
import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { APIError, apiClient } from '@/api/client'
import { knowledgeAPI } from '@/api/knowledge'
import { llmKeys } from '@/hooks/use-llm-request'
import { setProductLanguage } from '@/locales/i18n'
import type { MyLLMProvider } from '@/stores/model'
import type { DatasetDTO } from '@/types/api'
import { KnowledgeDetailLayout } from '../KnowledgeDetailLayout'
import { KnowledgeSettingsPage } from '../KnowledgeSettingsPage'

vi.mock('@/lib/toast', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
// Keep the real page, query hooks, API adapter, resolver and parser controls.
vi.mock('../settings/LinkDataSource', () => ({ LinkDataSource: () => null }))
Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true)
let root: Root
let container: HTMLDivElement
let client: QueryClient
let stored: DatasetDTO
let writes: Record<string, unknown>[]
let commits: number
let router: ReturnType<typeof createMemoryRouter>
const originalScrollIntoView = Element.prototype.scrollIntoView

// act() flushes a render loop synchronously, so vitest timers never fire;
// fail from inside React once a mount commits far more than a page load needs.
const COMMIT_BUDGET = 200
function countCommit() {
  commits += 1
  if (commits > COMMIT_BUDGET) {
    throw new Error(`Settings page exceeded ${COMMIT_BUDGET} commits`)
  }
}
// Waits only detect hangs. Under the full parallel suite one full-page render
// can take seconds, so the bound and the tests' own timeout leave room for it.
const WAIT_BOUND = 20_000
vi.setConfig({ testTimeout: 30_000 })

// A settled page stops committing; an async loop never goes quiet.
async function waitForQuiet() {
  let previous = -1
  await vi.waitFor(
    async () => {
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 20))
      })
      const quiet = commits === previous
      previous = commits
      expect(quiet, `still committing (${commits})`).toBe(true)
    },
    { timeout: WAIT_BOUND, interval: 0 },
  )
}

// Queries resolve on later macrotasks and dependent ones (the pipeline catalog)
// only start after the form renders, so wait for outcomes, not a fixed delay.
// The bound only detects hangs (see WAIT_BOUND).
async function waitForPage(check: () => void) {
  await vi.waitFor(
    async () => {
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 0))
      })
      check()
    },
    { timeout: WAIT_BOUND },
  )
}
async function render(strict = false) {
  commits = 0
  router = createMemoryRouter(
    [
      {
        path: '/knowledge/:id/settings',
        element: (
          <Profiler id="knowledge-settings" onRender={countCommit}>
            <KnowledgeSettingsPage />
          </Profiler>
        ),
      },
      { path: '*', element: <h1>Another page</h1> },
    ],
    { initialEntries: ['/knowledge/kb-1/settings'] },
  )
  const page = (
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
  await act(async () =>
    root.render(strict ? <StrictMode>{page}</StrictMode> : page),
  )
  // The form first renders defaults, then resets to the stored dataset.
  await waitForPage(() =>
    expect(field('Knowledge base name').querySelector('input')?.value).toBe(
      stored.name,
    ),
  )
}
function field(label: string): HTMLElement {
  const el = [...document.querySelectorAll('label')].find((x) =>
    x.textContent?.replace(/^\*/, '').startsWith(label),
  )
  expect(el, label).toBeDefined()
  const item = el!.closest<HTMLElement>('[data-slot="form-item"]')
  expect(item, label).not.toBeNull()
  return item!
}
async function input(label: string, value: string) {
  const el =
    field(label).querySelector<HTMLInputElement>('input[type=number]') ??
    field(label).querySelector<HTMLInputElement>('input')!
  expect(el.disabled).toBe(false)
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(el, value)
    el.dispatchEvent(new Event('input', { bubbles: true }))
  })
}
async function selectOption(label: string, value: string) {
  const trigger = () =>
    field(label).querySelector<HTMLButtonElement>('[role=combobox]')!
  // The parser catalog may still be loading after the dataset has rendered.
  await waitForPage(() => expect(trigger().disabled).toBe(false))
  await act(async () => trigger().click())
  await vi.waitFor(
    () =>
      expect(
        [...document.querySelectorAll('[role=option]')].some(
          (element) => element.getAttribute('data-value') === value,
        ),
      ).toBe(true),
    { timeout: WAIT_BOUND },
  )
  const option = [
    ...document.querySelectorAll<HTMLElement>('[role=option]'),
  ].find((element) => element.getAttribute('data-value') === value)
  expect(option, value).toBeDefined()
  await act(async () => option!.click())
}
async function save() {
  await act(async () => {
    document
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
  })
}
/** The chunk methods are cards, each with the method's name on it. */
const parserCards = () => [
  ...document.querySelectorAll<HTMLLabelElement>('label.parser-card'),
]
const methodOf = (card: Element | undefined) =>
  card?.querySelector('[data-method]')?.textContent
function selectedParser() {
  return methodOf(
    parserCards().find((card) => card.querySelector('[aria-checked=true]')),
  )
}
async function chooseParser(label: string) {
  const radio = () =>
    parserCards()
      .find((item) => methodOf(item) === label)
      ?.querySelector<HTMLButtonElement>('[role=radio]')
  // The list of methods may still be on its way after the dataset is shown.
  await waitForPage(() => expect(radio()?.disabled, label).toBe(false))
  await act(async () => radio()!.click())
}
function mockModels(load: () => Promise<unknown>) {
  vi.mocked(llmAPI.getMyLLMs).mockImplementation(
    load as typeof llmAPI.getMyLLMs,
  )
}
it('keeps a pipeline already loaded by the route when StrictMode repeats effects', async () => {
  stored.pipeline_id = 'a'.repeat(32)
  await act(async () => root.unmount())
  client.clear()
  root = createRoot(container)
  await client.fetchQuery(knowledgeDetailQueryOptions('kb-1'))
  await render(true)
  await waitForPage(() =>
    expect(document.body.textContent).toContain('Pipeline parameters'),
  )
  await waitForQuiet()
  expect(isUnsaved()).toBe(false)
  expect(writes).toHaveLength(0)
})

async function reload() {
  await act(async () => root.unmount())
  client.clear()
  client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  root = createRoot(container)
  await render()
}

beforeEach(async () => {
  Element.prototype.scrollIntoView = vi.fn()
  // Embedding options render theme-aware provider icons.
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: false,
    media: query,
    addEventListener() {},
    removeEventListener() {},
  }))
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  await setProductLanguage('en-US')
  stored = {
    id: 'kb-1',
    name: 'Docs',
    tenant_id: 'tenant-1',
    permission: 'team',
    document_count: 2,
    chunk_count: 8,
    chunk_method: 'naive',
    embedding_model: 'embedding@Builtin',
    parser_config: {
      layout_recognize: 'DeepDOC',
      chunk_token_num: 256,
      parent_child: { use_parent_child: true, children_delimiter: '\t' },
      overlapped_percent: 0.2,
      metadata: [{ key: 'author', description: 'Author', enum: ['Alice'] }],
      built_in_metadata: [{ key: 'source' }],
      enable_metadata: true,
      raptor: { use_raptor: false },
      graphrag: { use_graphrag: false },
    },
  }
  writes = []
  vi.spyOn(llmAPI, 'getMyLLMs').mockResolvedValue({})
  vi.spyOn(apiClient, 'get').mockImplementation(async (path) => {
    if (path === '/v1/language') return { language: 'python' } as never
    if (path === '/v1/pipelines')
      return {
        total: 5,
        canvas: ['general', 'qa', 'picture', 'table', 'tag'].map((id) => ({
          id,
          title: id,
          enabled: id !== 'tag',
        })),
      } as never
    if (path === '/users/me/models')
      return { tenant_id: 'tenant-1', parser_ids: '' } as never
    if (path === '/v1/datasets/kb-1') return structuredClone(stored) as never
    if (path === '/agents') return { total: 0, canvas: [] } as never
    throw new Error(`Unexpected GET ${path}`)
  })
  vi.spyOn(apiClient, 'post').mockImplementation(async (path) => {
    expect(path).toBe('/v1/datasets/kb-1/embedding/check')
    return { summary: { avg_cos_sim: 1 } } as never
  })
  vi.spyOn(apiClient, 'put').mockImplementation(async (path, body) => {
    expect(path).toBe('/v1/datasets/kb-1')
    const update = body as Record<string, unknown>
    writes.push(structuredClone(update))
    stored = {
      ...stored,
      ...update,
      ...((update.ext as object) || {}),
      parser_config: {
        ...stored.parser_config,
        ...(update.parser_config as object),
      },
    }
    return structuredClone(stored) as never
  })
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  await render()
})
afterEach(async () => {
  await act(async () => root.unmount())
  client.clear()
  container.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  Element.prototype.scrollIntoView = originalScrollIntoView
})

it('shows and replaces the saved global index model even with GraphRAG disabled', async () => {
  stored.parser_config = {
    ...stored.parser_config,
    llm_id: 'glm-5-turbo@ZHIPU-AI',
    raptor: { use_raptor: true },
  }
  mockModels(async () => ({
    OpenAI: {
      tags: 'CHAT',
      llm: [
        {
          id: '54',
          name: 'replacement',
          type: 'chat',
          status: '1',
          used_token: 0,
        },
        {
          id: '55',
          name: 'disabled',
          type: 'chat',
          status: '0',
          used_token: 0,
        },
        {
          id: '56',
          name: 'embedding',
          type: 'embedding',
          status: '1',
          used_token: 0,
        },
      ],
    },
  }))
  await reload()
  expect(field('Global index model').textContent).toContain('glm-5-turbo')
  await waitForPage(() =>
    expect(field('Global index model').textContent).toContain('Unavailable'),
  )
  await selectOption('Global index model', '54')
  await save()
  expect(writes[0]).toMatchObject({ parser_config: { llm_id: '54' } })
  await reload()
  expect(field('Global index model').textContent).toContain('replacement')
  expect(stored.parser_config?.graphrag?.use_graphrag).toBe(false)
})

it.each(['glm-5-turbo@ZHIPU-AI', '', null, undefined])(
  'preserves the saved parser model %s during an unrelated settings save',
  async (value) => {
    stored.parser_config = { ...stored.parser_config, llm_id: value }
    if (value === undefined) delete stored.parser_config.llm_id
    await reload()
    if (!value)
      expect(field('Global index model').textContent).toContain(
        'tenant default',
      )
    await input('Knowledge base name', 'Renamed docs')
    await save()
    expect(writes[0]).toMatchObject({ name: 'Renamed docs' })
    expect(stored.parser_config?.llm_id).toBe(value)
    const wireConfig = JSON.parse(JSON.stringify(writes[0].parser_config))
    expect(Object.hasOwn(wireConfig, 'llm_id')).toBe(value !== undefined)
  },
)

it('retains an edited parser draft when delayed model loading and refresh update the options', async () => {
  stored.embedding_model = 'late-embedding'
  let finishModelLoad!: (models: MyLLMProvider) => void
  let modelLoad = new Promise<MyLLMProvider>((resolve) => {
    finishModelLoad = resolve
  })
  vi.mocked(llmAPI.getMyLLMs).mockImplementation(async () => await modelLoad)
  await reload()
  await selectOption('PDF parser', 'Plain Text')
  await input('Recommended chunk size', '321')
  const models: MyLLMProvider = {
    Builtin: {
      tags: 'EMBEDDING',
      llm: [
        {
          type: 'embedding',
          name: 'late-embedding',
          used_token: 0,
          status: '1',
        },
      ],
    },
  }
  await act(async () => finishModelLoad(models))
  await vi.waitFor(
    () => expect(client.getQueryData(llmKeys.myLLMs())).toEqual(models),
    { timeout: WAIT_BOUND },
  )
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20))
  })
  expect(
    field('PDF parser').querySelector('[role=combobox]')?.textContent,
  ).toContain('Plain text')
  expect(
    field('Embedding model').querySelector('[role=combobox]')?.textContent,
  ).toContain('late-embedding')
  expect(
    field('Recommended chunk size').querySelector<HTMLInputElement>(
      'input[type=number]',
    )?.value,
  ).toBe('321')

  modelLoad = Promise.resolve({
    ...models,
    Vision: {
      tags: 'IMAGE2TEXT',
      llm: [{ type: 'image2text', name: 'vision-model', used_token: 0 }],
    },
  })
  await act(async () => {
    await client.refetchQueries({ queryKey: llmKeys.myLLMs() })
    await new Promise((resolve) => setTimeout(resolve, 20))
  })
  expect(
    field('PDF parser').querySelector('[role=combobox]')?.textContent,
  ).toContain('Plain text')
  await save()
  expect(writes[0]).toMatchObject({
    parser_config: { layout_recognize: 'Plain Text', chunk_token_num: 321 },
  })
  expect(writes[0]).not.toHaveProperty('embedding_model')
  await reload()
  expect(
    field('PDF parser').querySelector('[role=combobox]')?.textContent,
  ).toContain('Plain text')
})

for (const layoutValue of ['retired-vision@Provider', 'PaddleOCR']) {
  it(`preserves the exact unavailable parser value ${layoutValue} and unknown config during unrelated saves`, async () => {
    stored.parser_config = {
      ...stored.parser_config,
      layout_recognize: layoutValue,
      ext: { future_layout_option: { enabled: false } },
      future_parser_option: 'preserve',
    }
    await reload()
    expect(
      field('PDF parser').querySelector('[role=combobox]')?.textContent,
    ).toContain(layoutValue.split('@')[0])
    await input('Knowledge base name', 'Renamed docs')
    await save()
    expect(writes[0]).toMatchObject({
      name: 'Renamed docs',
      parser_config: {
        layout_recognize: layoutValue,
        ext: { future_layout_option: { enabled: false } },
        future_parser_option: 'preserve',
      },
    })
    await reload()
    expect(
      field('PDF parser').querySelector('[role=combobox]')?.textContent,
    ).toContain(layoutValue.split('@')[0])
    expect(stored.parser_config?.layout_recognize).toBe(layoutValue)
    expect(stored.parser_config?.ext).toEqual({
      future_layout_option: { enabled: false },
    })
  })
}

it('saves distinct OCR models and a full vision deployment ID, reads them back, then preserves a removed model', async () => {
  let models: MyLLMProvider = {
    PaddleOCR: {
      tags: 'OCR',
      llm: ['PaddleOCR-VL', 'PP-OCRv5'].map((name, index) => ({
        id: ['a', 'b'][index].repeat(32),
        type: 'ocr',
        name,
        used_token: 0,
        status: '1',
      })),
    },
    LocalAI: {
      tags: 'IMAGE2TEXT',
      llm: [
        {
          id: 'c'.repeat(32),
          type: 'image2text',
          name: 'vision@deployment___LocalAI',
          used_token: 0,
          status: '1',
        },
      ],
    },
  }
  vi.mocked(llmAPI.getMyLLMs).mockImplementation(async () =>
    structuredClone(models),
  )
  await reload()
  const selections = [
    {
      value: 'a'.repeat(32),
      label: 'PaddleOCR / PaddleOCR-VL',
    },
    { value: 'b'.repeat(32), label: 'PaddleOCR / PP-OCRv5' },
    {
      value: 'c'.repeat(32),
      label: 'LocalAI / vision@deployment___LocalAI',
    },
  ]
  for (const selection of selections) {
    await selectOption('PDF parser', selection.value)
    await save()
    expect(writes.at(-1)).toMatchObject({
      parser_config: { layout_recognize: selection.value },
    })
    expect(
      (await knowledgeAPI.knowledgeBase.get('kb-1')).parser_config
        ?.layout_recognize,
    ).toBe(selection.value)
    await reload()
    await vi.waitFor(
      () =>
        expect(
          field('PDF parser').querySelector('[role=combobox]')?.textContent,
        ).toContain(selection.label),
      { timeout: WAIT_BOUND },
    )
  }

  models = {}
  await act(async () => {
    await client.refetchQueries({ queryKey: llmKeys.myLLMs() })
  })
  const savedValue = selections[2].value
  await vi.waitFor(() =>
    expect(document.body.textContent).toContain(
      'The saved parser is unavailable',
    ),
  )
  expect(
    field('PDF parser').querySelector('[role=combobox]')?.textContent,
  ).toContain('Saved model · Unavailable')
  await input('Knowledge base name', 'Keep removed parser')
  await save()
  expect(writes.at(-1)).toMatchObject({
    name: 'Keep removed parser',
    parser_config: { layout_recognize: savedValue },
  })
  expect(
    (await knowledgeAPI.knowledgeBase.get('kb-1')).parser_config
      ?.layout_recognize,
  ).toBe(savedValue)
  await reload()
  await waitForPage(() =>
    expect(
      field('PDF parser').querySelector('[role=combobox]')?.textContent,
    ).toContain('Saved model · Unavailable'),
  )
})

it('does not expose PDF layout models for the Picture chunk method', async () => {
  await chooseParser('Picture')
  expect(document.querySelector('[aria-label="PDF parser"]')).toBeNull()
  expect(document.body.textContent).toContain(
    'The PDF parser selection does not affect images.',
  )
  await save()
  expect(writes[0]).toMatchObject({ chunk_method: 'picture' })
  await reload()
  expect(document.querySelector('[aria-label="PDF parser"]')).toBeNull()
})

it('reads canonical dataset fields and saves editable general options, then restores them after remount', async () => {
  expect(
    field('Recommended chunk size').querySelector<HTMLInputElement>(
      'input[type=number]',
    )?.value,
  ).toBe('256')
  expect(
    field('Use child chunks')
      .querySelector('[role="switch"]')
      ?.getAttribute('aria-checked'),
  ).toBe('true')
  expect(
    field('Child delimiter').querySelector<HTMLInputElement>('input')?.value,
  ).toBe('\\t')
  expect(
    field('Overlap percentage').querySelector<HTMLInputElement>(
      'input[type=number]',
    )?.value,
  ).toBe('20')
  await input('Recommended chunk size', '321')
  await input('Child delimiter', '\\n')
  await input('Overlap percentage', '15')
  await save()
  expect(writes).toHaveLength(1)
  expect(writes[0]).not.toHaveProperty('permission')
  expect(writes[0]).toMatchObject({
    chunk_method: 'naive',
    parser_config: {
      chunk_token_num: 321,
      overlapped_percent: 0.15,
      parent_child: { use_parent_child: true, children_delimiter: '\n' },
      metadata: [{ key: 'author', description: 'Author', enum: ['Alice'] }],
      raptor: { use_raptor: false },
      graphrag: { use_graphrag: false },
    },
  })
  expect(writes[0]).not.toHaveProperty('connectors')
  expect(stored.parser_config?.built_in_metadata).toEqual([{ key: 'source' }])
  await reload()
  expect(
    field('Recommended chunk size').querySelector<HTMLInputElement>(
      'input[type=number]',
    )?.value,
  ).toBe('321')
  expect(
    field('Child delimiter').querySelector<HTMLInputElement>('input')?.value,
  ).toBe('\\n')
  expect(
    field('Overlap percentage').querySelector<HTMLInputElement>(
      'input[type=number]',
    )?.value,
  ).toBe('15')
  await act(async () =>
    field('Use child chunks')
      .querySelector<HTMLButtonElement>('[role="switch"]')!
      .click(),
  )
  await save()
  expect(writes[1]).toMatchObject({
    parser_config: { parent_child: { use_parent_child: false } },
  })
  await reload()
  expect(
    field('Use child chunks')
      .querySelector('[role="switch"]')
      ?.getAttribute('aria-checked'),
  ).toBe('false')
  expect(document.body.textContent).not.toContain('Child delimiter')
})

it('keeps an edited draft available after a denied save', async () => {
  vi.mocked(apiClient.put).mockRejectedValueOnce(
    new APIError(200, '109', 'Denied'),
  )
  await input('Recommended chunk size', '321')
  await save()
  expect(writes).toHaveLength(0)
  expect(
    field('Recommended chunk size').querySelector<HTMLInputElement>(
      'input[type=number]',
    )?.value,
  ).toBe('321')
  expect(stored.parser_config?.chunk_token_num).toBe(256)
  await save()
  expect(writes).toHaveLength(1)
})

it('preserves a hydrated pipeline, saves via ext, and clears it when switching back to builtin', async () => {
  const pipelineId = 'a'.repeat(32)
  const originalGet = vi.mocked(apiClient.get).getMockImplementation()!
  vi.mocked(apiClient.get).mockImplementation(async (path, config) =>
    path === '/agents'
      ? ({
          total: 2,
          canvas: [
            {
              id: pipelineId,
              title: 'Document pipeline',
              tenant_id: 'tenant-1',
              canvas_category: 'dataflow_canvas',
            },
            {
              id: 'b'.repeat(32),
              title: 'Foreign pipeline',
              tenant_id: 'foreign',
              canvas_category: 'dataflow_canvas',
            },
          ],
        } as never)
      : originalGet(path, config),
  )
  stored.pipeline_id = pipelineId
  const pipeline = () =>
    document.querySelector<HTMLInputElement>(
      'input[role="combobox"][aria-label="Search pipelines"]',
    )?.value
  await reload()
  await waitForPage(() => expect(pipeline()).toBe('Document pipeline'))
  expect(document.body.textContent).not.toContain('Foreign pipeline')
  await input('Knowledge base name', '中文知识库 2026')
  await save()
  expect(writes[0]).toMatchObject({
    name: '中文知识库 2026',
    ext: { pipeline_id: pipelineId },
  })
  expect(writes[0]).not.toHaveProperty('chunk_method')
  expect(writes[0]).not.toHaveProperty('parser_config')
  await reload()
  await waitForPage(() => expect(pipeline()).toBe('Document pipeline'))
  await act(async () =>
    document
      .querySelector<HTMLButtonElement>('[role=radio][value="1"]')!
      .click(),
  )
  await save()
  expect(writes[1]).toMatchObject({
    chunk_method: 'naive',
    ext: { pipeline_id: '' },
  })
  await reload()
  expect(
    document
      .querySelector('[role=radio][value="1"]')
      ?.getAttribute('aria-checked'),
  ).toBe('true')
})

it('saves the graph, RAPTOR and its model for a base that parses with a pipeline', async () => {
  stored.pipeline_id = 'a'.repeat(32)
  stored.parser_config = { ...stored.parser_config, llm_id: 'glm@ZHIPU-AI' }
  await reload()
  await waitForQuiet()
  const toggle = (label: string) =>
    field(label).querySelector<HTMLButtonElement>('[role="switch"]')!
  await act(async () => toggle('Extract knowledge graph').click())
  await waitForQuiet()
  expect(isUnsaved()).toBe(true)
  expect(button('Save').disabled).toBe(false)
  await act(async () => toggle('Improve retrieval with RAPTOR').click())
  await save()
  await waitForQuiet()
  expect(writes).toHaveLength(1)
  expect(writes[0].parser_config).toMatchObject({
    graphrag: { use_graphrag: true, method: 'light' },
    raptor: { use_raptor: true },
    llm_id: 'glm@ZHIPU-AI',
  })
  // The pipeline cuts the documents up, so what is stored for that stays.
  for (const key of ['chunk_token_num', 'parent_child', 'metadata'])
    expect(writes[0].parser_config).not.toHaveProperty(key)
  expect(document.body.textContent).not.toContain('documents added from now on')

  await reload()
  await waitForQuiet()
  expect(toggle('Extract knowledge graph').getAttribute('aria-checked')).toBe(
    'true',
  )
  expect(
    toggle('Improve retrieval with RAPTOR').getAttribute('aria-checked'),
  ).toBe('true')
  expect(isUnsaved()).toBe(false)
  expect(stored.parser_config).toMatchObject({ chunk_token_num: 256 })
})

it.each(['Extractor:Words', 'imported'])(
  'edits %s using the declared operator, retains zero, and retries a rejected detail response',
  async (id) => {
    const pipelineId = 'a'.repeat(32)
    const original = vi.mocked(apiClient.get).getMockImplementation()!
    let owner = 'foreign'
    vi.mocked(apiClient.get).mockImplementation(async (path, config) => {
      const row = {
        id: pipelineId,
        title: 'Active pipeline',
        tenant_id: 'tenant-1',
        canvas_category: 'dataflow_canvas',
      }
      if (path === '/agents') return { total: 1, canvas: [row] } as never
      if (path === '/agents/' + pipelineId)
        return {
          ...row,
          tenant_id: owner,
          dsl: {
            components: {
              [id]: {
                obj: {
                  component_name: 'Extractor',
                  params: {
                    auto_questions: 9,
                    auto_keywords: 2,
                    llm_id: 'template',
                  },
                },
              },
              'Parser:Read': {
                obj: {
                  component_name: 'Parser',
                  params: { pdf: { remove_toc: true } },
                },
              },
            },
          },
        } as never
      return original(path, config)
    })
    stored.pipeline_id = pipelineId
    stored.parser_config = {
      ...stored.parser_config,
      [id]: { auto_questions: 4, auto_keywords: 2, llm_id: 'owned' },
    }
    await reload()
    const open = async () => {
      const panel = document.querySelector('details:has(summary)')!
      const button = [...document.querySelectorAll('summary')].find(
        (el) => el.textContent === 'Pipeline parameters',
      )!
      expect(panel).toBeTruthy()
      await act(async () => button.click())
    }
    await open()
    await waitForPage(() =>
      expect(document.body.textContent).toContain(
        'Unable to load the selected pipeline',
      ),
    )
    expect(document.body.textContent).not.toContain(id)
    owner = 'tenant-1'
    const retry = [
      ...document.querySelectorAll<HTMLButtonElement>('details button'),
    ].find((el) => el.textContent === 'Retry')!
    await act(async () => retry.click())
    const count = () =>
      [...document.querySelectorAll('details label')]
        .find((x) => x.textContent === 'Auto question extraction')
        ?.querySelector('input')
    await waitForPage(() => expect(count()?.value).toBe('4'))
    await act(async () => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value',
      )!.set!.call(count(), '0')
      count()!.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await save()
    expect(writes[0]).toMatchObject({ ext: { pipeline_id: pipelineId } })
    expect(writes[0].parser_config).toEqual({ [id]: { auto_questions: 0 } })
    await reload()
    await open()
    await waitForPage(() => expect(count()?.value).toBe('0'))
  },
)

it('rejects over-budget names and an empty pipeline mode before making a request', async () => {
  await input('Knowledge base name', '中'.repeat(43))
  await save()
  expect(writes).toHaveLength(0)
  expect(document.body.textContent).toContain('128 UTF-8 bytes')
  await input('Knowledge base name', '中文知识库')
  await act(async () =>
    document
      .querySelector<HTMLButtonElement>('[role=radio][value="2"]')!
      .click(),
  )
  await save()
  expect(writes).toHaveLength(0)
  expect(document.body.textContent).toContain('Select a valid data pipeline')
})

it.each([
  ['pending', () => new Promise<never>(() => {})],
  [
    'rejected',
    () => Promise.reject(new APIError(500, '500', 'Models unavailable')),
  ],
])(
  'settles and keeps parse edits while the models request is %s',
  async (_state, loadModels) => {
    mockModels(loadModels)
    await reload()
    await waitForQuiet()
    await chooseParser('Q&A')
    await waitForQuiet()
    expect(selectedParser()).toBe('Q&A')
    await act(async () =>
      document
        .querySelector<HTMLButtonElement>('[role=radio][value="2"]')!
        .click(),
    )
    await waitForQuiet()
    expect(
      document
        .querySelector('[role=radio][value="2"]')
        ?.getAttribute('aria-checked'),
    ).toBe('true')
    await act(async () =>
      document
        .querySelector<HTMLButtonElement>('[role=radio][value="1"]')!
        .click(),
    )
    await waitForQuiet()
    expect(selectedParser()).toBe('Q&A')
    await save()
    expect(writes[0]).toMatchObject({ chunk_method: 'qa' })
  },
)

it('keeps edits made before the models arrive and leaves an untouched embedding model out of the save', async () => {
  let resolveModels!: (models: unknown) => void
  mockModels(() => new Promise((resolve) => (resolveModels = resolve)))
  stored.embedding_model = 'text-embedding-v3'
  await reload()
  await input('Knowledge base name', 'Draft name')
  await chooseParser('Q&A')
  await act(async () =>
    resolveModels({
      Tongyi: {
        tags: 'TEXT EMBEDDING',
        llm: [{ name: 'text-embedding-v3', type: 'embedding', used_token: 0 }],
      },
    }),
  )
  await waitForQuiet()
  expect(field('Knowledge base name').querySelector('input')?.value).toBe(
    'Draft name',
  )
  expect(selectedParser()).toBe('Q&A')
  await save()
  expect(writes[0]).toMatchObject({
    name: 'Draft name',
    chunk_method: 'qa',
  })
  // A model that is gone would make the backend refuse the other changes too.
  expect(writes[0]).not.toHaveProperty('embedding_model')
  expect(stored.embedding_model).toBe('text-embedding-v3')
})

it.each([true, false])(
  'checks embedding compatibility before saving a changed model (compatible=%s)',
  async (compatible) => {
    mockModels(async () => ({
      Builtin: {
        llm: [
          { name: 'embedding', type: 'embedding', used_token: 0 },
          { name: 'candidate', type: 'embedding', used_token: 0 },
        ],
      },
    }))
    const check = vi
      .spyOn(apiClient, 'post')
      .mockImplementation(async (path, body) => {
        expect(path).toBe('/v1/datasets/kb-1/embedding/check')
        expect(body).toEqual({ embd_id: 'candidate@Builtin' })
        expect(writes).toHaveLength(0)
        if (!compatible)
          throw new APIError(200, '10', 'unsafe provider message')
        return { summary: { avg_cos_sim: 1 } } as never
      })
    await reload()
    await waitForPage(() =>
      expect(client.getQueryData(llmKeys.myLLMs())).toMatchObject({
        Builtin: {
          llm: expect.arrayContaining([
            expect.objectContaining({ name: 'candidate' }),
          ]),
        },
      }),
    )
    await waitForPage(() =>
      expect(
        field('Embedding model').querySelector<HTMLButtonElement>(
          '[role=combobox]',
        )!.disabled,
      ).toBe(false),
    )
    await selectOption('Embedding model', 'candidate@Builtin')
    await save()
    expect(check).toHaveBeenCalledOnce()
    expect(writes).toHaveLength(compatible ? 1 : 0)
    if (compatible)
      expect(writes[0]).toHaveProperty('embedding_model', 'candidate@Builtin')
    expect(field('Embedding model').textContent).toContain('candidate')
  },
)

it.each([true, false])(
  'checks a same-name model in another provider when the original is unavailable (compatible=%s)',
  async (compatible) => {
    stored.embedding_model = 'embedding@ProviderA'
    mockModels(async () => ({
      ProviderB: {
        llm: [{ name: 'embedding', type: 'embedding', used_token: 0 }],
      },
    }))
    const check = vi
      .mocked(apiClient.post)
      .mockImplementation(async (path, body) => {
        expect(path).toBe('/v1/datasets/kb-1/embedding/check')
        expect(body).toEqual({ embd_id: 'embedding@ProviderB' })
        expect(writes).toHaveLength(0)
        if (!compatible)
          throw new APIError(200, '10', 'unsafe provider message')
        return { summary: { avg_cos_sim: 1 } } as never
      })
    await reload()
    await waitForPage(() =>
      expect(client.getQueryData(llmKeys.myLLMs())).toHaveProperty('ProviderB'),
    )
    await waitForPage(() =>
      expect(
        field('Embedding model').querySelector<HTMLButtonElement>(
          '[role=combobox]',
        )!.disabled,
      ).toBe(false),
    )
    await selectOption('Embedding model', 'embedding@ProviderB')
    await save()
    expect(check).toHaveBeenCalledOnce()
    expect(writes).toHaveLength(compatible ? 1 : 0)
  },
)

it('saves table column roles and restores them after reload', async () => {
  stored.chunk_method = 'table'
  stored.parser_config = {
    table_column_mode: 'manual',
    table_column_names: ['title.with.dot', 'country', 'score'],
    table_column_roles: { 'title.with.dot': 'vectorize', country: 'metadata' },
  }
  await reload()
  expect(
    document.querySelector('[role=combobox][aria-label="title.with.dot"]')
      ?.textContent,
  ).toBe('Indexing')
  await act(async () =>
    (
      document.querySelector(
        '[role=combobox][aria-label="country"]',
      ) as HTMLButtonElement
    ).click(),
  )
  await act(async () =>
    (
      document.querySelector(
        '[role=option][data-value="both"]',
      ) as HTMLButtonElement
    ).click(),
  )
  await save()
  await waitForPage(() => expect(writes).toHaveLength(1))
  expect(writes[0].parser_config).toMatchObject({
    table_column_mode: 'manual',
    table_column_roles: { 'title.with.dot': 'indexing', country: 'both' },
  })
  await reload()
  expect(
    document.querySelector('[role=combobox][aria-label="country"]')
      ?.textContent,
  ).toBe('Both')
  await selectOption('Column mode', 'auto')
  expect(document.querySelector('[aria-label="Column roles"]')).toBeNull()
  await save()
  await waitForPage(() => expect(writes).toHaveLength(2))
  expect(writes[1].parser_config).toMatchObject({
    table_column_mode: 'auto',
    table_column_roles: { country: 'both' },
  })
})

it('resets a virtual table column window when returning to manual mode', async () => {
  stored.chunk_method = 'table'
  stored.parser_config = {
    table_column_mode: 'manual',
    table_column_names: Array.from(
      { length: 300 },
      (_, index) => `column_${index}`,
    ),
    table_column_roles: {},
  }
  await reload()
  expect(document.querySelector('[aria-label="column_0"]')).not.toBeNull()
  const list = document.querySelector('fieldset[aria-label="Column roles"]')!
  expect(list.querySelectorAll('[role=combobox]').length).toBeLessThanOrEqual(
    13,
  )
  await act(async () => {
    list.scrollTop = 12000
    list.dispatchEvent(new Event('scroll'))
  })
  expect(document.querySelector('[aria-label="column_0"]')).toBeNull()
  await selectOption('Column mode', 'auto')
  await selectOption('Column mode', 'manual')
  expect(document.querySelector('[aria-label="column_0"]')).not.toBeNull()
})

it('saves and reloads the spaCy NER GraphRAG method', async () => {
  stored.parser_config = {
    ...stored.parser_config,
    graphrag: { use_graphrag: true, method: 'light' },
  }
  await reload()
  await waitForPage(() => expect(field('Method')).toBeDefined())
  await selectOption('Method', 'ner')
  await save()
  await waitForPage(() =>
    expect(writes.at(-1)).toMatchObject({
      parser_config: { graphrag: { use_graphrag: true, method: 'ner' } },
    }),
  )
  await act(async () => root.unmount())
  root = createRoot(container)
  client.clear()
  await render()
  expect(field('Method').textContent).toContain('NER')
})

it('saves and reloads GraphRAG batch tokens and preserves the value in NER mode', async () => {
  stored.parser_config = {
    ...stored.parser_config,
    graphrag: {
      use_graphrag: true,
      method: 'light',
      batch_chunk_token_size: 4096,
    },
  }
  await reload()
  await waitForPage(() =>
    expect(field('Extraction batch tokens')).toBeDefined(),
  )
  await input('Extraction batch tokens', '2048')
  await save()
  await waitForPage(() =>
    expect(writes.at(-1)).toMatchObject({
      parser_config: { graphrag: { batch_chunk_token_size: 2048 } },
    }),
  )
  await act(async () => root.unmount())
  root = createRoot(container)
  client.clear()
  await render()
  expect(
    field('Extraction batch tokens').querySelector<HTMLInputElement>(
      'input[type=number]',
    )?.value,
  ).toBe('2048')
  await selectOption('Method', 'ner')
  expect(
    field('Extraction batch tokens').querySelector<HTMLInputElement>(
      'input[type=number]',
    )?.disabled,
  ).toBe(true)
  await save()
  await waitForPage(() =>
    expect(writes.at(-1)).toMatchObject({
      parser_config: {
        graphrag: { method: 'ner', batch_chunk_token_size: 2048 },
      },
    }),
  )
  await selectOption('Method', 'general')
  expect(
    field('Extraction batch tokens').querySelector<HTMLInputElement>(
      'input[type=number]',
    )?.value,
  ).toBe('2048')
  expect(
    field('Extraction batch tokens').querySelector<HTMLInputElement>(
      'input[type=number]',
    )?.disabled,
  ).toBe(false)
})

const button = (name: string, scope: ParentNode = document) =>
  [...scope.querySelectorAll<HTMLButtonElement>('button')].find(
    (item) => item.textContent === name,
  )!
const nameValue = () =>
  field('Knowledge base name').querySelector<HTMLInputElement>('input')!.value
const chunkSize = () =>
  field('Recommended chunk size').querySelector<HTMLInputElement>(
    'input[type=number]',
  )!.value
const isUnsaved = () => document.body.textContent!.includes('Unsaved changes')
const question = () => document.querySelector('[role="alertdialog"]')
const go = (path: string) => act(async () => void (await router.navigate(path)))
const refetch = async () => {
  await act(async () => {
    await client.refetchQueries()
  })
  await waitForQuiet()
}
const asksBeforeClosing = () => {
  const event = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(event)
  return event.defaultPrevented
}

it('knows whether there is anything to save', async () => {
  await waitForQuiet()
  expect(isUnsaved()).toBe(false)
  expect(button('Save').disabled).toBe(true)
  expect(button('Discard').disabled).toBe(true)

  await input('Recommended chunk size', '321')
  expect(isUnsaved()).toBe(true)
  expect(button('Save').disabled).toBe(false)
  // The old value typed again is no change.
  await input('Recommended chunk size', '256')
  expect(isUnsaved()).toBe(false)

  // This switch sets its delimiter without marking the form dirty.
  const children = () =>
    field('Use child chunks').querySelector<HTMLButtonElement>(
      '[role="switch"]',
    )!
  await act(async () => children().click())
  expect(isUnsaved()).toBe(true)

  await act(async () => button('Discard').click())
  expect(question()?.textContent).toContain('Discard unsaved changes?')
  await act(async () => button('Keep editing', question()!).click())
  expect(children().getAttribute('aria-checked')).toBe('false')
  await act(async () => button('Discard').click())
  await act(async () => button('Discard', question()!).click())
  expect(children().getAttribute('aria-checked')).toBe('true')
  expect(isUnsaved()).toBe(false)
  expect(writes).toHaveLength(0)
})

it('does not take a loaded pipeline for an edit', async () => {
  stored.pipeline_id = 'a'.repeat(32)
  await reload()
  await waitForQuiet()
  expect(isUnsaved()).toBe(false)
})

it('asks before edits are lost by leaving, and only then', async () => {
  await input('Knowledge base name', 'Draft')
  expect(asksBeforeClosing()).toBe(true)
  await go('/knowledge/kb-1/documents')
  expect(question()?.textContent).toContain('You have unsaved settings')
  await act(async () => button('Keep editing', question()!).click())
  expect(router.state.location.pathname).toBe('/knowledge/kb-1/settings')
  expect(nameValue()).toBe('Draft')

  await save()
  await waitForQuiet()
  expect(asksBeforeClosing()).toBe(false)
  await go('/knowledge/kb-1/documents')
  expect(document.body.textContent).toBe('Another page')
})

it('leaves without the edits when told to', async () => {
  await input('Knowledge base name', 'Draft')
  await go('/knowledge/kb-1/documents')
  await act(async () => button('Leave without saving', question()!).click())
  expect(document.body.textContent).toContain('Another page')
  expect(writes).toHaveLength(0)
})

it('keeps edits when the knowledge base is loaded again, and updates the rest', async () => {
  await input('Knowledge base name', 'Draft')
  stored = {
    ...stored,
    name: 'Renamed elsewhere',
    parser_config: { ...stored.parser_config, chunk_token_num: 700 },
  }
  await refetch()
  expect(nameValue()).toBe('Draft')
  expect(chunkSize()).toBe('700')
  expect(isUnsaved()).toBe(true)

  await act(async () => button('Discard').click())
  await act(async () => button('Discard', question()!).click())
  expect(nameValue()).toBe('Renamed elsewhere')
})

it('keeps what is typed while a save is running', async () => {
  let finish!: () => void
  const put = vi.mocked(apiClient.put).getMockImplementation()!
  vi.mocked(apiClient.put).mockImplementationOnce(async (...args) => {
    await new Promise<void>((resolve) => (finish = resolve))
    return put(...args)
  })
  await input('Knowledge base name', 'First')
  await save()
  await input('Knowledge base name', 'Second')
  await act(async () => finish())
  await waitForQuiet()
  expect(stored.name).toBe('First')
  expect(nameValue()).toBe('Second')
  expect(isUnsaved()).toBe(true)
})

it('says that changed chunking leaves existing documents alone', async () => {
  const note = () => document.body.textContent!
  await input('Knowledge base name', 'Renamed')
  await save()
  await waitForQuiet()
  expect(note()).not.toContain('documents added from now on')

  await input('Recommended chunk size', '321')
  await save()
  await waitForQuiet()
  expect(isUnsaved()).toBe(false)
  expect(note()).toContain('2 existing documents keep their own settings')
  const link = [...document.querySelectorAll('a')].find(
    (item) => item.textContent === 'Go to documents',
  )!
  expect(link.getAttribute('href')).toBe('/knowledge/kb-1/documents')
  // Parsing again would use the old settings of each document.
  expect(note()).not.toMatch(/re-?parse all/i)

  await act(async () =>
    document
      .querySelector<HTMLButtonElement>('[aria-label="Dismiss"]')!
      .click(),
  )
  expect(note()).not.toContain('documents added from now on')
})

it('saves over what the knowledge base is now, not over an earlier copy', async () => {
  // The whole form is sent, so an old copy would undo what others changed.
  await act(async () => router.navigate('/elsewhere'))
  stored.description = 'Written by a colleague'
  await act(async () => router.navigate('/knowledge/kb-1/settings'))
  await waitForQuiet()
  await input('Knowledge base name', 'Renamed docs')
  await save()
  expect(writes[0]).toMatchObject({
    name: 'Renamed docs',
    description: 'Written by a colleague',
  })
})

/** The page as the app shows it, inside the layout that reports failures. */
const renderInLayout = async () => {
  await act(async () => root.unmount())
  root = createRoot(container)
  const layout = createMemoryRouter(
    [
      {
        path: '/knowledge/:id',
        element: <KnowledgeDetailLayout />,
        children: [{ path: 'settings', element: <KnowledgeSettingsPage /> }],
      },
    ],
    { initialEntries: ['/knowledge/kb-1/settings'] },
  )
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <RouterProvider router={layout} />
      </QueryClientProvider>,
    ),
  )
}

it('is loading, not missing, until the knowledge base has been read', async () => {
  client.clear()
  const answer = Promise.withResolvers<unknown>()
  vi.mocked(apiClient.get).mockReturnValue(answer.promise as never)
  await renderInLayout()
  const page = () => document.body.textContent
  expect(page()).toBe('Loading...')
  expect(document.querySelector('[role="status"][aria-busy="true"]')).not.toBe(
    null,
  )
  await act(async () => answer.reject(new APIError(404, 'x', 'x')))
  await waitForPage(() => expect(page()).not.toBe('Loading...'))
  expect(page()).toContain('Retry')
})

it('is loading, not missing, while there is no connection to ask over', async () => {
  client.clear()
  onlineManager.setOnline(false)
  try {
    await renderInLayout()
    expect(document.body.textContent).toBe('Loading...')
  } finally {
    onlineManager.setOnline(true)
  }
})

it.each([
  ['keeps what is typed when the service cannot be reached', 503, true],
  ['closes a knowledge base that is no longer there', 404, false],
])('%s', async (_name, status, kept) => {
  await renderInLayout()
  const name = () =>
    document.querySelector<HTMLInputElement>('form input[name=name]')
  await waitForPage(() => expect(name()?.value).toBe('Docs'))
  await input('Knowledge base name', 'Half typed')
  vi.mocked(apiClient.get).mockRejectedValue(new APIError(status, 'x', 'x'))
  await act(async () => {
    await client.refetchQueries({ queryKey: ['knowledge'] })
  })
  await waitForPage(() =>
    expect(name()?.value).toBe(kept ? 'Half typed' : undefined),
  )
})

it.each(['general', 'knowledge_graph', 'retired-method'])(
  'keeps stored %s when saving an unrelated rename',
  async (method) => {
    stored.chunk_method = method
    await reload()
    await waitForPage(() =>
      method === 'general'
        ? expect(selectedParser()).toBe('General')
        : // It has no card any more, so it is named below the others.
          expect(document.body.textContent).toContain(
            `uses “${method === 'knowledge_graph' ? 'Knowledge Graph' : method}”`,
          ),
    )
    await input('Knowledge base name', 'Keep stored method')
    await save()
    expect(writes[0]).toMatchObject({ name: 'Keep stored method' })
    expect(writes[0]).not.toHaveProperty('chunk_method')
    expect(writes[0]).not.toHaveProperty('ext.pipeline_id')
    expect(stored.chunk_method).toBe(method)
  },
)

it('retains an unknown content language and retries explicit edits without changing the interface', async () => {
  stored.language = 'Thai'
  await reload()
  await waitForPage(() =>
    expect(field('Language').textContent).toContain('Thai'),
  )
  await input('Knowledge base name', 'Language demo')
  await save()
  expect(writes[0]).not.toHaveProperty('ext.language')
  expect(stored.language).toBe('Thai')
  await act(async () =>
    field('Language')
      .querySelector<HTMLButtonElement>('[role=combobox]')!
      .click(),
  )
  const languageOption = () =>
    [...document.querySelectorAll<HTMLElement>('[role=option]')].find(
      (item) => item.textContent === 'Chinese',
    )
  await waitForPage(() => expect(languageOption()).toBeDefined())
  await act(async () => languageOption()!.click())
  vi.mocked(apiClient.put).mockRejectedValueOnce(
    new APIError(200, '109', 'Denied'),
  )
  await save()
  expect(writes).toHaveLength(1)
  expect(field('Language').textContent).toContain('Chinese')
  expect(button('Save').disabled).toBe(false)
  await save()
  expect(writes[1]).toMatchObject({ ext: { language: 'Chinese' } })
  await reload()
  await waitForPage(() =>
    expect(field('Language').textContent).toContain('Chinese'),
  )
  expect(stored.document_count).toBe(2)
})

it('can rename a retired Tag dataset without rewriting its pipeline and migrate explicitly', async () => {
  stored.chunk_method = 'tag'
  await reload()
  await input('Knowledge base name', 'Old labels')
  await save()
  expect(writes[0]).toMatchObject({ name: 'Old labels' })
  for (const key of [
    'chunk_method',
    'parser_id',
    'parser_config',
    'ext.pipeline_id',
  ]) {
    expect(writes[0]).not.toHaveProperty(key)
  }
  expect(stored.chunk_method).toBe('tag')
  await chooseParser('Q&A')
  await save()
  expect(writes[1]).toMatchObject({ chunk_method: 'qa' })
  await reload()
  await waitForPage(() => expect(selectedParser()).toBe('Q&A'))
})

it.each(['general', 'naive'])(
  'shows the selected built-in explanation and illustrations for %s without changing the saved method',
  async (method) => {
    stored.chunk_method = method
    await reload()
    const examples = () =>
      [...document.querySelectorAll('button')].find(
        (button) => button.textContent === 'How it works, with examples',
      )
    await waitForPage(() => expect(selectedParser()).toBe('General'))
    await act(async () => examples()!.click())
    const images = () => [
      ...document.querySelectorAll<HTMLImageElement>('.parser-examples img'),
    ]
    await waitForPage(() => expect(images()).toHaveLength(2))
    expect(images().map((image) => image.getAttribute('alt'))).toEqual([
      'Example 1',
      'Example 2',
    ])
    expect(
      images().every(
        (image) =>
          image.loading === 'lazy' || image.getAttribute('loading') === 'lazy',
      ),
    ).toBe(true)
    expect(document.body.textContent).toContain('The page layout is analyzed')
    const general = images().map((image) => image.src)
    expect(new Set(general).size).toBe(2)
    await chooseParser('Q&A')
    await waitForPage(() => expect(selectedParser()).toBe('Q&A'))
    if (examples()?.getAttribute('aria-expanded') !== 'true')
      await act(async () => examples()!.click())
    await waitForPage(() => expect(images()).toHaveLength(2))
    expect(images().map((image) => image.src)).not.toEqual(general)
    await act(async () =>
      document
        .querySelector<HTMLButtonElement>('[role=radio][value="2"]')!
        .click(),
    )
    await waitForPage(() => expect(examples()).toBeUndefined())
    expect(images()).toHaveLength(0)
    expect(writes).toHaveLength(0)
    expect(stored.chunk_method).toBe(method)
  },
)
