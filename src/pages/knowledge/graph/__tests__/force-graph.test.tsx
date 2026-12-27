import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { KnowledgeGraph } from '@/types/api'
import { ForceGraph } from '../components/force-graph'

interface Drawn {
  id: string
  data?: Record<string, unknown>
  states: string[]
  update: (data: object) => void
}
type Handler = (event: { target: { id?: string } }) => void

/** Keeps what it draws in a plain object by ID, as G6 does. */
const g6 = vi.hoisted(() => ({
  drawn: {} as Record<string, Drawn>,
  handlers: new Map<string, Handler>(),
  behaviors: [] as unknown[],
  showAround: vi.fn(),
  hold: false,
  render: () => {},
}))
vi.mock('@antv/g', () => ({ CustomEvent: Event }))
vi.mock('../components/graph-camera', () => ({
  GraphCamera: class {
    start() {}
    shot() {}
    adjust() {}
    release() {}
    reveal() {}
    showAround = g6.showAround
    destroy() {}
  },
}))
vi.mock('@antv/g6', () => ({
  GraphEvent: {
    BEFORE_RENDER: 'render',
    AFTER_LAYOUT: 'layout',
    AFTER_TRANSFORM: 'after',
    BEFORE_TRANSFORM: 'before',
  },
  Graph: class {
    destroyed = false
    private ready = () => {}
    constructor(
      private options: { data: Record<string, Drawn[]>; behaviors: unknown[] },
    ) {
      g6.drawn = {}
      g6.behaviors = options.behaviors
    }
    once(_: string, ready: () => void) {
      this.ready = ready
    }
    on(name: string, handler: Handler) {
      g6.handlers.set(name, handler)
    }
    async render() {
      const { nodes, edges } = this.options.data
      for (const element of [...nodes, ...edges]) {
        const current = g6.drawn[element.id]
        if (current) current.update(element)
        else g6.drawn[element.id] = { ...element, states: [], update() {} }
      }
      if (g6.hold) g6.render = this.ready
      else this.ready()
    }
    getZoom = () => 1
    getNodeData = (id?: string) => (id ? g6.drawn[id] : this.options.data.nodes)
    getElementType = () => 'node'
    getElementData = (id: string) => g6.drawn[id]
    getElementState = (id: string) => g6.drawn[id].states
    async setElementState(patch: Record<string, string[]>) {
      for (const [id, states] of Object.entries(patch))
        g6.drawn[id].states = states
    }
    updateNodeData() {}
    updateEdgeData() {}
    destroy() {
      this.destroyed = true
    }
  },
}))

const names = ['constructor', '__proto__', 'toString', 'Plain']
const data: KnowledgeGraph = {
  nodes: names.map((id) => ({ id, label: id, type: 'A', properties: {} })),
  edges: [
    {
      id: 'valueOf',
      source: 'constructor',
      target: '__proto__',
      label: 'knows',
      properties: {},
    },
  ],
}
const drawn = (label: string) =>
  Object.values(g6.drawn).find((element) => element.data?.label === label)!

let root: Root
const container = document.createElement('div')
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  )
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }))
  g6.hold = false
  g6.showAround.mockClear()
  root = createRoot(container)
})
afterEach(async () => {
  await act(async () => root.unmount())
  vi.unstubAllGlobals()
})

it('draws entities that are called like the insides of an object', async () => {
  const errors = vi.spyOn(console, 'error')
  const onNodeClick = vi.fn()
  const onEdgeClick = vi.fn()
  const show = (selection: Parameters<typeof ForceGraph>[0]['selection']) =>
    act(async () =>
      root.render(
        <ForceGraph
          data={data}
          selection={selection}
          onNodeClick={onNodeClick}
          onEdgeClick={onEdgeClick}
          onCanvasClick={() => {}}
        />,
      ),
    )
  await show({ type: 'node', id: '__proto__' })
  expect(g6.behaviors).toContainEqual(
    expect.objectContaining({
      type: 'hover-activate',
      degree: 1,
      inactiveState: 'hover-inactive',
    }),
  )
  expect(errors).not.toHaveBeenCalled()
  // Everything is there, by its own name.
  for (const name of [...names, 'knows']) expect(drawn(name)).toBeDefined()

  expect(drawn('__proto__').states).toEqual(['selected'])
  expect(drawn('constructor').states).toEqual(['lit'])
  expect(drawn('knows').states).toEqual(['lit'])
  expect(drawn('toString').states).toEqual(['inactive'])
  await show({ type: 'edge', id: 'valueOf' })
  expect(drawn('knows').states).toEqual(['selected'])
  expect(drawn('__proto__').states).toEqual(['lit'])

  // A click is reported by the name the callers know.
  g6.handlers.get('node:click')!({ target: { id: drawn('constructor').id } })
  expect(onNodeClick).toHaveBeenLastCalledWith('constructor')
  g6.handlers.get('edge:click')!({ target: { id: drawn('knows').id } })
  expect(onEdgeClick).toHaveBeenLastCalledWith('valueOf')
})

it.each(['replace', 'clear', 'leave'])(
  'defers the initial selection until the viewport exists (%s)',
  async (action) => {
    g6.hold = true
    const show = (id: string | null) =>
      act(async () =>
        root.render(
          <ForceGraph
            data={data}
            selection={id ? { type: 'node', id } : null}
            onNodeClick={vi.fn()}
            onEdgeClick={vi.fn()}
            onCanvasClick={vi.fn()}
          />,
        ),
      )
    await show('constructor')
    expect(g6.showAround).not.toHaveBeenCalled()
    await show('__proto__')
    await show('Plain')
    if (action === 'clear') await show(null)
    if (action === 'leave') await act(async () => root.render(null))
    expect(g6.showAround).not.toHaveBeenCalled()
    await act(async () => g6.render())
    if (action === 'replace') {
      expect(g6.showAround).toHaveBeenCalledExactlyOnceWith(
        new Set([drawn('Plain').id]),
      )
      await show('constructor')
      expect(g6.showAround).toHaveBeenLastCalledWith(
        new Set([drawn('constructor').id, drawn('__proto__').id]),
      )
    } else expect(g6.showAround).not.toHaveBeenCalled()
  },
)

it('renders a node description as text and discards the tooltip on exit', async () => {
  const note = '<img src=x onerror=alert()> 可读说明'
  await act(async () =>
    root.render(
      <ForceGraph
        data={{
          nodes: [
            {
              id: 'isolated',
              type: 'Product',
              label: 'Name',
              properties: { description: note },
            },
          ],
          edges: [],
        }}
        selection={null}
        onCanvasClick={vi.fn()}
        onNodeClick={vi.fn()}
        onEdgeClick={vi.fn()}
      />,
    ),
  )
  await act(async () =>
    g6.handlers.get('node:pointerover')!({ target: { id: drawn('Name').id } }),
  )
  const tip = container.querySelector('[role=tooltip]')
  expect(tip?.textContent).toContain(note)
  expect(tip?.querySelector('img')).toBeNull()
  await act(async () => g6.handlers.get('canvas:pointermove')!({ target: {} }))
  expect(container.querySelector('[role=tooltip]')).toBeNull()
})
