import { createInstance } from 'i18next'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { useForm } from 'react-hook-form'
import { I18nextProvider } from 'react-i18next'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Input } from '@/components/ui/input'
import { Operator } from '../../../constant'
import {
  buildGraphNode,
  deserializeDslToGraph,
  serializeGraphToDsl,
} from '../../../operators/serializers'
import useGraphStore from '../../../store'
import type { RAGFlowNodeType } from '../../../types'
import { useValues } from '../use-values'
import { useWatchFormChange } from '../use-watch-change'

vi.mock('@/hooks/model-owner', () => ({ useSharedModelOwner: () => false }))
vi.mock('@/hooks/use-model-provider-request', () => ({
  useDefaultModelReference: () => ({ reference: null }),
}))
vi.mock('@/hooks/use-llm-request', () => ({
  useFetchMyLLMs: () => ({ myLLMs: {} }),
}))

const i18n = createInstance()
let container: HTMLDivElement
let root: Root
beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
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
  const defaults = useValues(node)
  const form = useForm({ defaultValues: defaults })
  useWatchFormChange(node.id, form)
  return (
    <>
      <Input {...form.register('prompts')} />
      <button
        onClick={() => form.setValue('prompts', '', { shouldDirty: true })}
      >
        Clear
      </button>
    </>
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
  return container.querySelector('input')!.value
}

it('keeps the empty user prompt after save and reopen with a stale legacy field', async () => {
  const node = buildGraphNode(Operator.Agent, {
    id: 'Agent:age',
    form: {
      sys_prompt: 'User answer: {UserFillUp:age@years}',
      user_prompt: 'old question',
      prompts: [{ role: 'user', content: '{sys.query}' }],
    },
  })
  expect(await mount(node, 'initial')).toBe('{sys.query}')
  await act(async () => container.querySelector('button')!.click())
  const { nodes, edges } = useGraphStore.getState()
  const saved = serializeGraphToDsl({ graph: { nodes, edges } })
  expect(saved.components[node.id].obj.params).toMatchObject({
    sys_prompt: 'User answer: {UserFillUp:age@years}',
    prompts: [{ role: 'user', content: '' }],
  })
  const restored = deserializeDslToGraph(saved).graph.nodes.find(
    (item) => item.id === node.id,
  )!
  expect(await mount(restored, 'restored')).toBe('')
})

it('uses the legacy question only when the user prompt is absent', async () => {
  for (const [name, form, want] of [
    ['absent', { user_prompt: 'old question' }, 'old question'],
    [
      'string',
      { user_prompt: 'old question', prompts: 'Ask {sys.query}' },
      'Ask {sys.query}',
    ],
    ['blank string', { user_prompt: 'old question', prompts: '' }, ''],
    [
      'empty array',
      { user_prompt: 'old question', prompts: [] },
      'old question',
    ],
  ] as const) {
    const node = buildGraphNode(Operator.Agent, { id: 'Agent:age' })
    // Older graph snapshots can supply the original form directly.
    const snapshot = { ...node, data: { ...node.data, form: { ...form } } }
    expect(await mount(snapshot, name)).toBe(want)
  }
})

it('preserves the default query on new nodes with no configured user prompt', async () => {
  const node = buildGraphNode(Operator.Agent, { id: 'Agent:new' })
  expect(await mount(node, 'new')).toBe('{sys.query}')
})
