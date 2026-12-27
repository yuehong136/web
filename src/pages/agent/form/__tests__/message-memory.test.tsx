import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { memoryAPI } from '@/api/memory'
import { memoryListAPI } from '@/api/memory-list'
import { MessageForm } from '../message'
import en from '@/locales/en-US/flow'
import zh from '@/locales/zh-CN/flow'
import useGraphStore from '../../store'
import { BeginId, Operator } from '../../constant'
import {
  buildGraphNode,
  deserializeDslToGraph,
  serializeGraphToDsl,
} from '../../operators'
import type { RAGFlowNodeType } from '../../types'
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}))
vi.mock('@/components/prompt-editor', () => ({
  PromptEditor: () => <textarea aria-label="owned-message-content" />,
}))
let root: Root, container: HTMLDivElement, cache: QueryClient
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  Element.prototype.scrollIntoView = vi.fn()
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  cache = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  vi.spyOn(memoryListAPI, 'list').mockResolvedValue({
    memory_list: [
      {
        id: 'memory-old',
        name: 'Old memory',
        embd_id: 'Vector A',
        embedding_space: 'first',
      },
      {
        id: 'memory-new',
        name: 'New memory',
        embd_id: 'Vector B',
        embedding_space: 'first',
      },
      {
        id: 'other',
        name: 'Other memory',
        embd_id: 'Vector C',
        embedding_space: 'other',
      },
    ],
    total_count: 3,
  } as Awaited<ReturnType<typeof memoryListAPI.list>>)
})
afterEach(async () => {
  await act(async () => root.unmount())
  cache.clear()
  container.remove()
  useGraphStore.setState({ nodes: [], edges: [] })
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})
async function render(enabled?: boolean, ids = ['memory-old']) {
  const form: Record<string, unknown> = {
    content: ['Owned response'],
    memory_ids: ids,
  }
  if (enabled !== undefined) form.structured_memory = enabled
  const node = buildGraphNode(Operator.Message, { id: 'Message:source', form })
  if (enabled === undefined)
    delete (node.data.form as Record<string, unknown>).structured_memory
  await act(async () => {
    useGraphStore.setState({
      nodes: [
        buildGraphNode(Operator.Begin, { id: BeginId }),
        node,
      ] as RAGFlowNodeType[],
      edges: [],
    })
    root.render(
      <QueryClientProvider client={cache}>
        <MessageForm key={String(enabled)} node={node as RAGFlowNodeType} />
      </QueryClientProvider>,
    )
  })
}

function structuredSwitch() {
  const labels = [...container.querySelectorAll('label')]
  const label = labels.find((el) => el.textContent === 'flow.structuredMemory')!
  return document.getElementById(label.htmlFor) as HTMLButtonElement
}
function current() {
  return useGraphStore.getState().nodes.find((n) => n.id === 'Message:source')!
    .data.form as Record<string, unknown>
}
async function openMemorySelector() {
  await vi.waitFor(() => expect(container.textContent).toContain('Old memory'))
  const triggers = [...container.querySelectorAll<HTMLButtonElement>('button')]
  const selector = triggers.find((el) =>
    el.textContent?.includes('Old memory'),
  )!
  await act(async () => selector.click())
}
const option = (key: string) =>
  document.querySelector<HTMLElement>(`[data-value="${key}"]`)!

it('legacy Message starts off, an explicit switch writes a boolean and a saved reload restores it', async () => {
  await render()
  expect(structuredSwitch().getAttribute('aria-checked')).toBe('false')
  await act(async () => structuredSwitch().click())
  await vi.waitFor(() => expect(current().structured_memory).toBe(true))
  const dsl = serializeGraphToDsl({
    graph: { nodes: useGraphStore.getState().nodes, edges: [] },
  })
  expect(dsl.components['Message:source'].obj.params.structured_memory).toBe(
    true,
  )
  const reloaded = deserializeDslToGraph(
    JSON.parse(JSON.stringify(dsl)),
  ).graph.nodes.find((n) => n.id === 'Message:source')!
  await act(async () =>
    root.render(
      <QueryClientProvider client={cache}>
        <MessageForm key="reloaded" node={reloaded as RAGFlowNodeType} />
      </QueryClientProvider>,
    ),
  )
  expect(structuredSwitch().getAttribute('aria-checked')).toBe('true')
  await act(async () => structuredSwitch().click())
  await vi.waitFor(() => expect(current().structured_memory).toBe(false))
})
it('changing the memory selection preserves the explicit mode and never creates sources or runs maintenance', async () => {
  const create = vi.spyOn(memoryAPI.sources, 'create'),
    maintenance = vi.spyOn(memoryAPI.dreaming, 'create')
  await render(true)
  await openMemorySelector()
  await vi.waitFor(() =>
    expect(document.querySelector('[data-value="memory-new"]')).not.toBeNull(),
  )
  await act(async () =>
    document.querySelector<HTMLElement>('[data-value="memory-new"]')!.click(),
  )
  await vi.waitFor(() =>
    expect(current().memory_ids).toEqual(['memory-old', 'memory-new']),
  )
  expect(current().structured_memory).toBe(true)
  expect(create).not.toHaveBeenCalled()
  expect(maintenance).not.toHaveBeenCalled()
})

it('explains authenticated structured scope in both locales and preserves the legacy User ID when switching modes', async () => {
  expect(en.flow.structuredMemoryDescription).toContain(
    'Uses the current authenticated user; User ID applies only to the legacy mode.',
  )
  expect(zh.flow.structuredMemoryDescription).toContain(
    '结构化模式使用当前认证用户；用户 ID 仅影响旧模式。',
  )
  await render()
  expect(container.textContent).toContain('flow.structuredMemoryDescription')
  const label = [...container.querySelectorAll('label')].find(
    (el) => el.textContent === 'flow.userId',
  )!
  const input = document.getElementById(label.htmlFor) as HTMLInputElement
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(input, ' legacy user ')
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await act(async () => structuredSwitch().click())
  await vi.waitFor(() => expect(current().structured_memory).toBe(true))
  expect(current().user_id).toBe(' legacy user ')
  await act(async () => structuredSwitch().click())
  await vi.waitFor(() => expect(current().structured_memory).toBe(false))
  expect(current().user_id).toBe(' legacy user ')
})

it('uses server vector spaces, lets the user remove stale selections and unlocks the menu after clearing', async () => {
  await render(true, ['memory-old', 'other'])
  await openMemorySelector()
  await vi.waitFor(() => expect(option('memory-new')).not.toBeNull())
  expect(option('memory-new').textContent).toContain('Vector B')
  expect(container.textContent).toContain('flow.memoryEmbeddingConflict')
  expect(option('memory-new').hasAttribute('data-disabled')).toBe(true)
  await act(async () => option('other').click())
  await vi.waitFor(() => expect(current().memory_ids).toEqual(['memory-old']))
  expect(option('memory-new').hasAttribute('data-disabled')).toBe(false)
  expect(option('other').hasAttribute('data-disabled')).toBe(true)
  await act(async () => option('other').click())
  expect(current().memory_ids).toEqual(['memory-old'])
  await act(async () => option('memory-old').click())
  await vi.waitFor(() => expect(current().memory_ids).toEqual([]))
  expect(option('other').hasAttribute('data-disabled')).toBe(false)
  await act(async () => option('other').click())
  await vi.waitFor(() => expect(current().memory_ids).toEqual(['other']))
})

it('never guesses the embedding space of an unavailable selected bank', async () => {
  await render(true, ['memory-old', 'missing'])
  await openMemorySelector()
  await vi.waitFor(() => expect(option('memory-new')).not.toBeNull())
  expect(option('memory-new').hasAttribute('data-disabled')).toBe(true)
  expect(current().memory_ids).toEqual(['memory-old', 'missing'])
  await act(async () => option('memory-old').click())
  await vi.waitFor(() => expect(current().memory_ids).toEqual(['missing']))
  expect(option('memory-new').hasAttribute('data-disabled')).toBe(true)
})

it('falls back to exact embedding IDs when the server omits vector space metadata', async () => {
  vi.mocked(memoryListAPI.list).mockResolvedValue({
    memory_list: [
      { id: 'memory-old', name: 'Old memory', embd_id: 'a' },
      { id: 'memory-new', name: 'New memory', embd_id: 'b' },
      { id: 'matching', name: 'Matching', embd_id: 'a' },
    ],
    total_count: 3,
  } as Awaited<ReturnType<typeof memoryListAPI.list>>)
  await render(true)
  await openMemorySelector()
  await vi.waitFor(() => expect(option('matching')).not.toBeNull())
  expect(option('matching').hasAttribute('data-disabled')).toBe(false)
  expect(option('memory-new').hasAttribute('data-disabled')).toBe(true)
})

it('only offers individual banks and keeps a cleared selection empty when saved', async () => {
  await render(true)
  await openMemorySelector()
  await vi.waitFor(() => expect(option('memory-new')).not.toBeNull())
  const choices = () =>
    Array.from(document.querySelectorAll('[role=option][data-value]'), (item) =>
      item.getAttribute('data-value'),
    )
  expect(choices()).toEqual(['memory-old', 'memory-new', 'other'])
  const search = document.querySelector<HTMLInputElement>(
    '[role=combobox] input, input[role=combobox],input[cmdk-input],input[type=search]',
  )!
  expect(search).not.toBeNull()
  await act(async () => {
    for (const modifiers of [{ ctrlKey: true }, { metaKey: true }]) {
      search.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'a', bubbles: true, ...modifiers }),
      )
    }
  })
  expect(current().memory_ids).toEqual(['memory-old'])
  await act(async () => option('memory-new').click())
  await vi.waitFor(() =>
    expect(current().memory_ids).toEqual(['memory-old', 'memory-new']),
  )
  expect(option('other').getAttribute('aria-disabled')).toBe('true')
  await act(async () =>
    container
      .querySelector<HTMLButtonElement>('button[aria-label="common.clear"]')!
      .click(),
  )
  await vi.waitFor(() => expect(current().memory_ids).toEqual([]))
  expect(current().structured_memory).toBe(true)
  const dsl = serializeGraphToDsl({
    graph: { nodes: useGraphStore.getState().nodes, edges: [] },
  })
  expect(dsl.components['Message:source'].obj.params.memory_ids).toEqual([])
  const reloaded = deserializeDslToGraph(JSON.parse(JSON.stringify(dsl)))
  expect(
    reloaded.graph.nodes.find((n) => n.id === 'Message:source')!.data.form,
  ).toMatchObject({ memory_ids: [], structured_memory: true })
})
