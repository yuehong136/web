import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { knowledgeFiles } from '@/api/knowledge-files'
import { useAuthStore } from '@/stores/auth'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { createInstance } from 'i18next'
import { I18nextProvider } from 'react-i18next'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import enFlow from '@/locales/en-US/flow'
import zhFlow from '@/locales/zh-CN/flow'
import { Operator } from '../../../constant'
import {
  buildGraphNode,
  deserializeDslToGraph,
  serializeGraphToDsl,
} from '../../../operators/serializers'
import useGraphStore from '../../../store'
import type { RAGFlowNodeType } from '../../../types'
import { ExtractorForm } from '..'

vi.mock('../../../hooks/use-build-options', () => ({
  useBuildNodeOutputOptions: () => [],
}))
vi.mock('../../components/llm-select-field', () => ({
  LLMSelectField: () => <span data-model="true" />,
}))
vi.mock('../../components/llm-setting', () => ({
  LlmSetting: () => <span data-custom="true" />,
}))
vi.mock('@/components/prompt-editor', () => ({
  PromptEditor: ({ value }: { value: string }) => (
    <span data-prompt>{value}</span>
  ),
}))

const i18n = createInstance()
let client: QueryClient
let container: HTMLDivElement
let root: Root
beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  await i18n.init({
    lng: 'en-US',
    resources: {
      'en-US': { translation: enFlow },
      'zh-CN': { translation: zhFlow },
    },
  })
  client = new QueryClient()
  vi.spyOn(knowledgeFiles, 'sourceName').mockResolvedValue(null)
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  client.clear()
  vi.restoreAllMocks()
  container.remove()
  useGraphStore.setState({ nodes: [], edges: [], clickedToolId: '' })
  vi.unstubAllGlobals()
})

const id = 'Extractor:AutoExtractDefault'

async function mount(node: RAGFlowNodeType, key: string) {
  useGraphStore.setState({ nodes: [node], edges: [] })
  await act(async () =>
    root.render(
      <I18nextProvider i18n={i18n}>
        <QueryClientProvider client={client}>
          <ExtractorForm key={key} node={node} />
        </QueryClientProvider>
      </I18nextProvider>,
    ),
  )
}

function save() {
  return serializeGraphToDsl({
    graph: { nodes: useGraphStore.getState().nodes, edges: [] },
  })
}

function counts() {
  return [...container.querySelectorAll<HTMLInputElement>('input[type=number]')]
}

async function change(index: number, value: string) {
  const control = counts()[index]!
  const setter = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    'value',
  )!.set!
  await act(async () => {
    setter.call(control, value)
    control.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

it('saves per-chunk counts without enabling custom prompts, then reopens and disables both', async () => {
  const disabled = {
    field_name: '',
    auto_keywords: 0,
    auto_questions: 0,
    sys_prompt: '',
    prompts: '',
  }
  await mount(
    buildGraphNode(Operator.Extractor, {
      id,
      form: disabled,
    }) as RAGFlowNodeType,
    'first',
  )
  expect(container.textContent).toContain(i18n.t('flow.extractorPassThrough'))
  expect(container.querySelector('[data-model], [data-prompt]')).toBeNull()
  expect(counts().map((control) => control.value)).toEqual(['0', '0', '0'])
  await change(0, '3')
  await change(1, '2')
  expect(container.querySelector('[data-model]')).not.toBeNull()
  expect(container.querySelector('[data-prompt]')).toBeNull()
  const dsl = save()
  expect(dsl.components?.[id].obj.params).toMatchObject({
    ...disabled,
    auto_keywords: 3,
    auto_questions: 2,
  })
  const { graph } = deserializeDslToGraph(dsl)
  await mount(
    graph.nodes.find((node) => node.id === id)! as RAGFlowNodeType,
    'reopened',
  )
  expect(counts().map((control) => control.value)).toEqual(['3', '2', '0'])
  await act(async () => {
    await i18n.changeLanguage('zh-CN')
  })
  expect(container.textContent).toContain('每块关键词数')
  await change(0, '-1')
  await change(1, '0.5')
  expect(counts().map((control) => control.value)).toEqual(['3', '2', '0'])
  await change(0, '')
  await change(1, '0')
  expect(save().components?.[id].obj.params).toMatchObject(disabled)
  expect(container.textContent).toContain('分块将原样传递，不调用模型。')
})

it('preserves the user prompt and model of an existing custom node when automatic terms change', async () => {
  const form = {
    field_name: 'summary',
    llm_id: 'chat@east@OpenAI',
    sys_prompt: 'Custom',
    prompts: 'User',
  }
  await mount(
    buildGraphNode(Operator.Extractor, { id, form }) as RAGFlowNodeType,
    'custom',
  )
  expect(
    [...container.querySelectorAll('[data-prompt]')].map(
      (area) => area.textContent,
    ),
  ).toEqual(['Custom', 'User'])
  await change(1, '1')
  expect(save().components?.[id].obj.params).toMatchObject({
    ...form,
    auto_keywords: 0,
    auto_questions: 1,
  })
})

it('round trips a tag-only operator without setting a prompt or losing an inaccessible source when disabled', async () => {
  const form = { auto_tags: 3, tag_file_id: 'old-file' }
  await mount(
    buildGraphNode(Operator.Extractor, { id, form }) as RAGFlowNodeType,
    'tags',
  )
  expect(container.textContent).toContain('old-file')
  expect(container.querySelector('[data-model]')).not.toBeNull()
  expect(container.querySelector('[data-custom], [data-prompt]')).toBeNull()
  expect(counts()[2]?.max).toBe('10')
  await change(2, '11')
  await change(2, '-1')
  await change(2, '2.5')
  const saved = save()
  expect(saved.components?.[id].obj.params).toMatchObject({
    ...form,
    field_name: '',
    sys_prompt: '',
    prompts: '',
  })
  const { graph } = deserializeDslToGraph(saved)
  await mount(
    graph.nodes.find((entry) => entry.id === id)! as RAGFlowNodeType,
    'reload',
  )
  expect(counts()[2]!.value).toBe('3')
  await change(2, '0')
  expect(container.querySelector('[data-model]')).toBeNull()
  expect(save().components?.[id].obj.params).toMatchObject({
    auto_tags: 0,
    tag_file_id: 'old-file',
  })
  const clear = [...container.querySelectorAll('button')].find(
    (item) => item.textContent === 'common.clear',
  )!
  await act(async () => clear.click())
  expect(save().components?.[id].obj.params).toMatchObject({
    auto_tags: 0,
    tag_file_id: '',
  })
})

it('keeps a saved pass-through extractor free of the default summary reference', async () => {
  const form = {
    field_name: '',
    auto_keywords: 0,
    auto_tags: 0,
    auto_questions: 0,
    llm_id: '',
  }
  const saved = buildGraphNode(Operator.Extractor, {
    id,
    form,
  }) as RAGFlowNodeType
  expect(saved.data.form).toMatchObject({
    ...form,
    sys_prompt: '',
    prompts: '',
  })
  await mount(saved, 'builtin')
  await change(2, '3')
  expect(save().components?.[id].obj.params).toMatchObject({
    ...form,
    auto_tags: 3,
    sys_prompt: '',
    prompts: '',
  })
})

it('opens folders without selecting them and preserves source labels only for the current identity', async () => {
  const file = {
    id: 'list',
    parent_id: 'inside',
    type: 'doc',
    name: 'Subject.XLSX',
    kbs_info: [],
  }
  const list = vi
    .spyOn(knowledgeFiles, 'list')
    .mockImplementation(async (parent, page) => {
      if (parent === 'inside')
        return {
          folder: 'inside',
          total: 2,
          entries: [file, { ...file, id: 'binary', name: 'old.xls' }],
        }
      if (page === 2)
        return {
          folder: 'root',
          total: 21,
          entries: [
            {
              ...file,
              id: 'inside',
              parent_id: 'root',
              type: 'folder',
              name: 'Topics',
            },
          ],
        }
      return {
        folder: 'root',
        total: 21,
        entries: [
          { ...file, id: 'hidden', type: 'folder', name: '.Knowledgebase' },
        ],
      }
    })
  list.mockRejectedValueOnce(new Error('access denied'))
  const click = async (text: string) => {
    const button = () =>
      [...container.querySelectorAll('button')].find(
        (el) => el.textContent === text,
      )
    await vi.waitFor(() => expect(button()).toBeDefined())
    await act(async () => button()!.click())
  }
  const form = { auto_tags: 0, tag_file_id: '' }
  await mount(
    buildGraphNode(Operator.Extractor, { id, form }) as RAGFlowNodeType,
    'files',
  )
  await click(i18n.t('flow.extractorTagPick'))
  await click('common.retry')
  await click('common.nextPage')
  expect(container.textContent).not.toContain('.Knowledgebase')
  await click('Topics')
  expect(save().components?.[id].obj.params).toMatchObject(form)
  await click(file.name)
  expect(container.textContent).not.toContain('old.xls')
  expect(save().components?.[id].obj.params).toMatchObject({
    auto_tags: 0,
    tag_file_id: file.id,
  })
  for (const count of [1, 10]) {
    await change(2, String(count))
    expect(save().components?.[id].obj.params).toMatchObject({
      auto_tags: count,
      tag_file_id: file.id,
    })
  }
  const { graph } = deserializeDslToGraph(save())
  vi.mocked(knowledgeFiles.sourceName).mockResolvedValueOnce(file.name)
  await mount(
    graph.nodes.find((item) => item.id === id)! as RAGFlowNodeType,
    'reopen',
  )
  await vi.waitFor(() => expect(container.textContent).toContain(file.name))
  const original = useAuthStore.getState().token
  try {
    vi.mocked(knowledgeFiles.sourceName).mockRejectedValueOnce(
      new Error('Permission denied'),
    )
    await act(async () => useAuthStore.setState({ token: 'next-actor' }))
    expect(container.textContent).not.toContain(file.name)
    expect(container.textContent).toContain(file.id)
    await click('common.clear')
    expect(save().components?.[id].obj.params).toMatchObject({
      tag_file_id: '',
      auto_tags: 10,
    })
  } finally {
    await act(async () => useAuthStore.setState({ token: original }))
  }
})
