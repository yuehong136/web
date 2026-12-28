import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { createInstance } from 'i18next'
import { I18nextProvider } from 'react-i18next'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import enFlow from '@/locales/en-US/flow'
import zhFlow from '@/locales/zh-CN/flow'
import { Operator } from '../../../constant'
import { buildGraphNode } from '../../../operators/serializers'
import useGraphStore from '../../../store'

import type { RAGFlowNodeType } from '../../../types'
import { QueritForm, QueritToolForm } from '..'
import { parseQueritSettings } from '../schema'
import {
  queritToolSettings,
  initialQueritValues,
} from '../../../constant/querit'

vi.mock('../../../hooks/use-get-begin-query', () => ({
  useBuildPromptVariableOptions: () => [],
}))
const mock = vi.hoisted(() => ({
  tools: {
    agentNodeId: 'Agent:one',
    toolIndex: 0,
    id: 'search-id',
    tool: { params: { count: 2 } },
  },
}))
vi.mock('../../tool/use-selected-tool', () => ({
  useSelectedTool: () => mock.tools,
}))
const i18n = createInstance()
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
    fallbackLng: 'en-US',
    resources: {
      'en-US': { translation: enFlow },
      'zh-CN': { translation: zhFlow },
    },
  })
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})
afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  useGraphStore.setState({ nodes: [], edges: [] })
  vi.unstubAllGlobals()
})
const currentNode = () => useGraphStore.getState().nodes[0]
const saved = () => currentNode().data.form
async function render(node: RAGFlowNodeType, tool = false) {
  useGraphStore.setState({ nodes: [node], edges: [] })
  await act(async () =>
    root.render(
      <I18nextProvider i18n={i18n}>
        {tool ? <QueritToolForm node={node} /> : <QueritForm node={node} />}
      </I18nextProvider>,
    ),
  )
}
async function input(selector: string, value: string) {
  const field = container.querySelector<HTMLInputElement>(selector)!
  expect(field).not.toBeNull()
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(field, value)
    field.dispatchEvent(new Event('input', { bubbles: true }))
  })
  return field
}
async function click(selector: string) {
  const button = container.querySelector<HTMLButtonElement>(selector)!
  expect(button).not.toBeNull()
  await act(async () => button.click())
}
it('keeps numeric drafts out of the canvas and restores defaults and lists', async () => {
  const node = buildGraphNode(Operator.QueritSearch, {
    id: 'QueritSearch:one',
  }) as RAGFlowNodeType
  await render(node)
  expect(container.textContent).toContain('Result limit')
  await input('[name=count]', '4')
  expect(saved().count).toBe(4)
  await input('[name=count]', '1.5')
  expect(container.querySelector('[role=alert]')?.textContent).toContain(
    'whole number',
  )
  await input('[name=time_range]', 'm1')
  expect(saved().count).toBe(4)
  expect(saved().time_range).toBe('')
  await input('[name=count]', '10')
  expect(saved().time_range).toBe('m1')
  await input('[name=chunks_per_doc]', '0')
  expect(saved().chunks_per_doc).toBe(3)
  await input('[name=chunks_per_doc]', '2')
  await input('[name=time_range]', 'd0')
  expect(saved().time_range).toBe('m1')
  await input('[name=time_range]', '')
  await click(
    'button[aria-expanded="false"][aria-controls]:not([role="combobox"])',
  )
  const first = await input(
    'input[placeholder="example.org"]',
    '  docs.example.com  ',
  )
  await act(async () => {
    first.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }),
    )
  })
  expect(saved().site_include).toEqual(['docs.example.com'])
  await click('button[aria-label="Remove docs.example.com"]')
  expect(saved()).toMatchObject({
    site_include: [],
    time_range: '',
    count: 10,
    chunks_per_doc: 2,
    query: 'sys.query',
  })
  expect(node.data.form).toEqual(initialQueritValues)
  const second = buildGraphNode(Operator.QueritSearch, {
    id: 'QueritSearch:two',
    form: { count: 5 },
  }) as RAGFlowNodeType
  await render(second)
  expect(container.querySelector<HTMLInputElement>('[name=count]')?.value).toBe(
    '5',
  )
})
it('updates only one nested tool and never supplies a runtime query or output fields', async () => {
  await i18n.changeLanguage('zh-CN')
  const tools = [
    {
      component_name: Operator.QueritSearch,
      id: 'search-id',
      params: { count: 2 },
    },
    { component_name: Operator.TavilySearch, params: { api_key: 'other' } },
  ]
  const node = buildGraphNode(Operator.Agent, {
    id: 'Agent:one',
    form: { tools },
  }) as RAGFlowNodeType
  await render(node, true)
  expect(container.textContent).toContain('结果上限')
  expect(container.textContent).not.toContain('formalized_content')
  expect(container.querySelector('[name=query]')).toBeNull()
  await input('input[type=password]', ' new-key ')
  await input('[name=count]', '9')
  await input('[name=chunks_per_doc]', '4')
  expect(saved().tools).toEqual([
    {
      ...tools[0],
      params: { ...queritToolSettings(), api_key: 'new-key', count: 9 },
    },
    tools[1],
  ])
  expect(node.data.form.tools).toEqual(tools)
})
it('does not mutate defaults or admit incomplete filter or range values', () => {
  const first = queritToolSettings()
  first.site_include.push('x')
  expect(queritToolSettings().site_include).toEqual([])
  for (const bad of [
    { count: true },
    { count: 0 },
    { site_include: [' '] },
    { time_range: 'y0' },
    { query: ' ' },
  ])
    expect(
      parseQueritSettings({ ...initialQueritValues, ...bad }, false).success,
    ).toBe(false)
  expect(
    parseQueritSettings(
      {
        ...first,
        query: 'not sent',
        outputs: {},
        time_range: '2026-01-01to2026-06-30',
      },
      true,
    ).data,
  ).toEqual({ ...first, time_range: '2026-01-01to2026-06-30' })
})
