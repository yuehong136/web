import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { createInstance } from 'i18next'
import { I18nextProvider } from 'react-i18next'
import { useForm } from 'react-hook-form'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Form } from '@/components/ui/form'
import { Operator } from '../../../constant'
import {
  buildGraphNode,
  deserializeDslToGraph,
  serializeGraphToDsl,
} from '../../../operators/serializers'
import useGraphStore from '../../../store'
import type { RAGFlowNodeType } from '../../../types'
import { LlmSetting } from '../../components/llm-setting'
import { useWatchFormChange } from '../use-watch-change'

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
  await i18n.init({ lng: 'en-US', resources: {} })
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
})
afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  useGraphStore.setState({ nodes: [], edges: [] })
  vi.unstubAllGlobals()
})

function Settings({ node }: { node: RAGFlowNodeType }) {
  const form = useForm({ defaultValues: node.data.form })
  useWatchFormChange(node.id, form)
  return (
    <Form {...form}>
      <LlmSetting hideModel showTemperatureSwitch />
    </Form>
  )
}

async function mount(node: RAGFlowNodeType, key: string) {
  useGraphStore.setState({ nodes: [node], edges: [] })
  await act(async () =>
    root.render(
      <I18nextProvider i18n={i18n}>
        <Settings key={key} node={node} />
      </I18nextProvider>,
    ),
  )
}

function save() {
  const { nodes, edges } = useGraphStore.getState()
  return serializeGraphToDsl({ graph: { nodes, edges } })
}

function toggle() {
  return container.querySelector<HTMLButtonElement>(
    '[role="switch"][aria-label="Temperature"]',
  )!
}

it('round trips enabled zero and keeps the value when explicitly disabled', async () => {
  const node = buildGraphNode(Operator.Agent, {
    id: 'Agent:main',
    form: { temperature: 0 },
  })
  await mount(node, 'draft')
  expect(toggle().getAttribute('aria-checked')).toBe('false')
  expect(
    save().components[node.id].obj.params.temperatureEnabled,
  ).toBeUndefined()
  await act(async () => toggle().click())
  const saved = save()
  expect(saved.components[node.id].obj.params).toMatchObject({
    temperature: 0,
    temperatureEnabled: true,
  })
  const restored = deserializeDslToGraph(saved).graph.nodes.find(
    (item) => item.id === node.id,
  )!
  await mount(restored, 'restored')
  expect(toggle().getAttribute('aria-checked')).toBe('true')
  await act(async () => toggle().click())
  expect(save().components[node.id].obj.params).toMatchObject({
    temperature: 0,
    temperatureEnabled: false,
  })
})
