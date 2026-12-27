import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { createInstance } from 'i18next'
import { I18nextProvider } from 'react-i18next'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import enFlow from '@/locales/en-US/flow'
import zhFlow from '@/locales/zh-CN/flow'
import { Operator, initialYahooFinanceValues } from '../../../constant'
import {
  buildGraphNode,
  deserializeDslToGraph,
  serializeGraphToDsl,
} from '../../../operators/serializers'
import useGraphStore from '../../../store'
import type { RAGFlowNodeType } from '../../../types'
import YahooFinanceToolForm from '../../tool/yahoo-finance-form'
import { YahooFinanceForm } from '..'

vi.mock('@/hooks/use-mcp-request', () => ({
  useFetchMCPServers: () => ({ data: { mcp_servers: [] } }),
}))
vi.mock('../../../hooks/use-get-begin-query', () => ({
  useBuildPromptVariableOptions: () => [],
}))
vi.mock('../../../hooks/use-add-node', () => ({
  useInitializeOperatorParams: () => ({
    initialFormValuesMap: {
      [Operator.YahooFinance]: initialYahooFinanceValues,
    },
  }),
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
  useGraphStore.setState({ nodes: [], edges: [], clickedToolId: '' })
  vi.unstubAllGlobals()
})

function toggle(text: string) {
  const label = [...container.querySelectorAll('label')].find(
    (label) => label.textContent === text,
  )
  expect(label).toBeDefined()
  return document.getElementById(label!.htmlFor)!
}

it.each(['node', 'tool'])(
  'saves and reopens share and income switches on a %s',
  async (surface) => {
    const isTool = surface === 'tool'
    const entry = buildGraphNode(
      isTool ? Operator.Agent : Operator.YahooFinance,
      {
        id: isTool ? 'Agent:one' : 'YahooFinance:one',
        form: isTool
          ? {
              tools: [
                {
                  id: 'quote',
                  component_name: Operator.YahooFinance,
                  params: { history: true },
                },
              ],
            }
          : { stock_code: 'sys.query', history: true },
      },
    ) as RAGFlowNodeType
    useGraphStore.setState({
      nodes: [entry],
      edges: [],
      clickedToolId: isTool ? 'quote' : '',
    })
    const Form = isTool ? YahooFinanceToolForm : YahooFinanceForm
    async function mount(node: RAGFlowNodeType, key: string) {
      await act(async () =>
        root.render(
          <I18nextProvider i18n={i18n}>
            <Form key={key} node={node} />
          </I18nextProvider>,
        ),
      )
    }
    await mount(entry, 'initial')
    expect(toggle('Info').getAttribute('aria-checked')).toBe('true')
    expect(toggle('News').getAttribute('aria-checked')).toBe('true')
    for (const label of ['Shares outstanding', 'Income statement']) {
      expect(toggle(label).getAttribute('aria-checked')).toBe('false')
      await act(async () => toggle(label).click())
    }
    const dsl = serializeGraphToDsl({
      graph: { nodes: useGraphStore.getState().nodes, edges: [] },
    })
    const params = dsl.components?.[entry.id].obj.params
    const expected = { count: true, income_stmt: true, history: true }
    expect(params).toMatchObject(
      isTool
        ? { tools: [{ params: expected }] }
        : { stock_code: 'sys.query', ...expected },
    )
    const { graph } = deserializeDslToGraph(dsl)
    useGraphStore.setState({ nodes: graph.nodes, edges: graph.edges })
    await mount(
      graph.nodes.find((node) => node.id === entry.id)! as RAGFlowNodeType,
      'reloaded',
    )
    await act(async () => {
      await i18n.changeLanguage('zh-CN')
    })
    for (const label of ['发行在外股数', '利润表']) {
      expect(toggle(label).getAttribute('aria-checked')).toBe('true')
      await act(async () => toggle(label).click())
    }
    const after = serializeGraphToDsl({
      graph: { nodes: useGraphStore.getState().nodes, edges: graph.edges },
    })
    const disabled = { count: false, income_stmt: false, history: true }
    expect(after.components?.[entry.id].obj.params).toMatchObject(
      isTool
        ? { tools: [{ params: disabled }] }
        : { stock_code: 'sys.query', ...disabled },
    )
  },
)
