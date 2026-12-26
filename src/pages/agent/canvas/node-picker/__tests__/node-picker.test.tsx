import type { Edge } from '@xyflow/react'
import { Position } from '@xyflow/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act } from 'react'
import { MemoryRouter } from 'react-router-dom'
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'
import { agentAPI } from '@/api/agent'
import {
  findOption,
  installFloatingDom,
} from '@/components/ui/__tests__/helpers/floating-dom'
import {
  createReactHarness,
  press as pressKey,
} from '@/components/ui/__tests__/helpers/react-harness'
import { toast } from '@/lib/toast'
import { setProductLanguage } from '@/locales/i18n'
import { useAuthStore } from '@/stores/auth'
import type { UserInfo } from '@/types/api'
import { NodeHandleId, Operator } from '../../../constant'
import { startHistory, undo } from '../../../history/graph-history'
import { useAddNode } from '../../../hooks/use-add-node'
import useGraphStore from '../../../store'
import type { RAGFlowNodeType } from '../../../types'
import { openNodePicker, resetCanvasState } from '../../canvas-state'
import type { PickerTarget } from '../../canvas-state'
import { NodePicker, NodePickerPanel } from '..'
import { recentOperators } from '../recent'

vi.mock('@/hooks/model-owner', () => ({ useSharedModelOwner: () => false }))
vi.mock('@/hooks/use-model-provider-request', () => ({
  useDefaultModelReference: () => ({ reference: 'chat-model' }),
}))
vi.mock('@/hooks/use-llm-request', () => ({
  useFetchMyLLMs: () => ({ myLLMs: undefined }),
}))

const node = (
  label: string,
  x: number,
  y: number,
  extra: Partial<RAGFlowNodeType> = {},
  form: object = {},
) =>
  ({
    id: `${label}:0`,
    type: 'ragNode',
    position: { x, y },
    measured: { width: 200, height: 80 },
    data: { label, name: `${label}_0`, form },
    ...extra,
  }) as RAGFlowNodeType
const edge = (source: string, target: string, sourceHandle = 'start') =>
  ({
    id: `${source}-${target}`,
    source: `${source}:0`,
    target: `${target}:0`,
    sourceHandle,
    targetHandle: 'end',
  }) as Edge

const graph = () => useGraphStore.getState()
const ofType = (label: string) =>
  graph().nodes.find(({ data }) => data.label === label)!
const links = () =>
  graph().edges.map(({ source, sourceHandle, target, targetHandle }) =>
    [source, sourceHandle, target, targetHandle].join(' '),
  )

// The viewport shows the canvas at half size.
const flow = {
  screenToFlowPosition: ({ x, y }: { x: number; y: number }) => ({
    x: x * 2,
    y: y * 2,
  }),
  flowToScreenPosition: ({ x, y }: { x: number; y: number }) => ({
    x: x / 2,
    y: y / 2,
  }),
  getViewport: () => ({ x: 0, y: 0, zoom: 0.5 }),
  setViewport: vi.fn(async () => true),
} as never

const onNodeCreated = vi.fn()
const onDismissDrop = vi.fn()
const Host = () => (
  <NodePicker
    flow={flow}
    addCanvasNode={useAddNode(flow).addCanvasNode}
    onNodeCreated={onNodeCreated}
    onDismissDrop={onDismissDrop}
  />
)

const view = createReactHarness()
let client: QueryClient
let restoreDom: () => void
let stop: () => void

async function open(
  target: PickerTarget,
  { nodes, edges = [] }: { nodes: RAGFlowNodeType[]; edges?: Edge[] },
  pipeline = false,
) {
  useGraphStore.setState({ ...useGraphStore.getInitialState(), edges })
  graph().setNodes(nodes)
  stop = startHistory()
  await view.render(
    <QueryClientProvider client={client}>
      <MemoryRouter
        initialEntries={[pipeline ? '/?category=dataflow_canvas' : '/']}
      >
        <Host />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  await act(async () => openNodePicker(target, { x: 10, y: 10 }))
  await vi.waitFor(() => expect(field()).not.toBeNull())
}

const field = () => document.querySelector<HTMLInputElement>('input')!
const press = (key: string) => pressKey(key, field())
const type = (text: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(field(), text)
    field().dispatchEvent(new Event('input', { bubbles: true }))
  })
const options = () =>
  [...document.querySelectorAll('[role="option"]')].map(
    (option) => option.textContent,
  )
const headings = () =>
  [...document.querySelectorAll('[role="group"]')].map(
    (group) =>
      document.getElementById(group.getAttribute('aria-labelledby') ?? '')
        ?.textContent,
  )
const highlighted = () =>
  document.querySelector('[role="option"][data-highlighted]')?.textContent
const footer = () => document.querySelector('p[aria-live]')!.textContent
const closed = () =>
  vi.waitFor(() => expect(document.querySelector('input')).toBeNull())

beforeAll(() => NodePickerPanel.preload())
beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  restoreDom = installFloatingDom()
  await setProductLanguage('en-US')
  vi.spyOn(toast, 'error').mockImplementation(() => 1)
  onNodeCreated.mockClear()
  onDismissDrop.mockClear()
  recentOperators.clear()
  useAuthStore.setState({ user: { id: 'u', tenant_id: 't' } as UserInfo })
  client = new QueryClient()
})
afterEach(async () => {
  await view.cleanup()
  stop()
  resetCanvasState()
  client.clear()
  useGraphStore.setState(useGraphStore.getInitialState())
  useAuthStore.setState({ user: null })
  restoreDom()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  await setProductLanguage('zh-CN')
})

const canvas: PickerTarget = { kind: 'canvas', point: { x: 100, y: 50 } }

describe('the list', () => {
  it('starts in the search field and is run by the keyboard alone', async () => {
    await open(canvas, { nodes: [node(Operator.Begin, 0, 0)] })
    await vi.waitFor(() => expect(document.activeElement).toBe(field()))
    expect(headings()[0]).toBe('Foundation')
    expect(options()).not.toContain('Exit loop')
    expect(highlighted()).toBe('Agent')
    const described = footer()
    expect(described).toBeTruthy()

    // On from the last of one group to the first of the next.
    await press('ArrowDown')
    await press('ArrowDown')
    expect(highlighted()).toBe(options()[2])
    expect(footer()).not.toBe(described)

    await type('邮件')
    expect(options()[0]).toBe('Email')
    await press('Enter')
    await closed()
    expect(ofType(Operator.Email)).toMatchObject({
      position: { x: 200, y: 100 },
      selected: true,
    })
    expect(onNodeCreated).not.toHaveBeenCalled()

    act(() => undo())
    expect(graph().nodes).toHaveLength(1)
  })

  it('puts what was used last on top until something is typed', async () => {
    for (const operator of [Operator.Email, Operator.Code, Operator.ExitLoop])
      recentOperators.remember(operator)
    await open(canvas, { nodes: [] })
    expect(headings()[0]).toBe('Recently used')
    // ExitLoop has no place here.
    expect(options().slice(0, 3)).toEqual(['Code', 'Email', 'Agent'])
    await type('email')
    expect(headings()).not.toContain('Recently used')
    await press('Enter')
    expect(recentOperators.get()).toEqual([
      Operator.Email,
      Operator.ExitLoop,
      Operator.Code,
    ])
  })

  it('leaves the letters of an input method alone', async () => {
    await open(canvas, { nodes: [] })
    await act(async () => {
      field().dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'Enter',
          bubbles: true,
          cancelable: true,
          isComposing: true,
        }),
      )
    })
    expect(graph().nodes).toHaveLength(0)
    expect(field()).toBeTruthy()
  })

  it('says so when nothing matches', async () => {
    await open(canvas, { nodes: [] })
    await type('zzz')
    expect(options()).toEqual([])
    expect(document.body.textContent).toContain('Nothing found for “zzz”')
  })
})

describe('a pipeline', () => {
  it('offers another try when the catalogue does not load', async () => {
    const list = vi
      .spyOn(agentAPI, 'listIngestionComponents')
      .mockRejectedValueOnce(new Error('down'))
      .mockResolvedValue([
        { name: 'parser', category: 'ingestion' },
        { name: 'extractor', category: 'ingestion' },
        { name: 'retrieval', category: 'agent' },
      ] as never)
    await open(canvas, { nodes: [node(Operator.Parser, 0, 0)] }, true)
    await vi.waitFor(() =>
      expect(document.querySelector('[role="alert"]')).not.toBeNull(),
    )
    expect(options()).toEqual([])
    const retry = [...document.querySelectorAll('button')].find(
      (button) => button.textContent === 'Retry',
    )!
    await act(async () => retry.click())
    expect(list).toHaveBeenCalledTimes(2)
    // There is a Parser already, and one is all a pipeline can have.
    await vi.waitFor(() => expect(options()).toHaveLength(1))
    expect(findOption('Parser')).toBeUndefined()
  })
})

describe('beside a node', () => {
  it('joins the new node to the handle and steps past what is there', async () => {
    await open(
      {
        kind: 'handle',
        source: {
          nodeId: 'Agent:0',
          id: NodeHandleId.Start,
          type: 'source',
          position: Position.Right,
        },
      },
      {
        nodes: [node(Operator.Agent, 0, 0), node(Operator.Code, 300, 0)],
        edges: [edge(Operator.Agent, Operator.Code)],
      },
    )
    await type('email')
    await press('Enter')
    const email = ofType(Operator.Email)
    expect(links()).toContain(`Agent:0 start ${email.id} end`)
    expect(email.position).toEqual({ x: 260, y: 104 })
  })

  it('puts it in front when opened from an entry', async () => {
    await open(
      {
        kind: 'handle',
        source: {
          nodeId: 'Message:0',
          id: NodeHandleId.End,
          type: 'target',
          position: Position.Left,
        },
      },
      { nodes: [node(Operator.Message, 0, 0)] },
    )
    await type('email')
    await press('Enter')
    const email = ofType(Operator.Email)
    expect(links()).toEqual([`${email.id} start Message:0 end`])
    expect(email.position.x).toBeLessThan(-200)
  })

  it('takes the place of a dropped connection, or clears it on Escape', async () => {
    const start = {
      nodes: [
        node(Operator.Agent, 0, 0),
        node(Operator.Placeholder, 400, 90, { draggable: false }),
      ],
      edges: [edge(Operator.Agent, Operator.Placeholder)],
    }
    const target: PickerTarget = {
      kind: 'drop',
      placeholderId: 'Placeholder:0',
    }
    await open(target, start)
    await type('email')
    await press('Enter')
    const email = ofType(Operator.Email)
    expect(email.position).toEqual({ x: 400, y: 90 })
    expect(onNodeCreated).toHaveBeenCalledExactlyOnceWith(email.id)
    await closed()
    expect(onDismissDrop).toHaveBeenCalledOnce()

    await act(async () => openNodePicker(target, { x: 10, y: 10 }))
    await press('Escape')
    await closed()
    expect(onDismissDrop).toHaveBeenCalledTimes(2)
    expect(onNodeCreated).toHaveBeenCalledOnce()
  })
})

describe('in the middle of an edge', () => {
  const pair = {
    nodes: [node(Operator.Agent, 0, 0), node(Operator.Message, 300, 0)],
    edges: [edge(Operator.Agent, Operator.Message)],
  }
  const middle: PickerTarget = { kind: 'edge', edgeId: 'Agent-Message' }

  it('joins both halves and makes room, as one step', async () => {
    await open(middle, pair)
    await type('code')
    await press('Enter')
    const code = ofType(Operator.Code)
    expect(links()).toEqual([
      `Agent:0 start ${code.id} end`,
      `${code.id} start Message:0 end`,
    ])
    expect(ofType(Operator.Message).position.x).toBeGreaterThan(500)
    expect(code.position.x).toBe(100 + 56 + 104)

    act(() => undo())
    expect(graph().nodes.map(({ position }) => position.x)).toEqual([0, 300])
    expect(links()).toEqual(['Agent:0 start Message:0 end'])
  })

  it('says why an operator cannot go there, and adds nothing', async () => {
    await open(middle, pair)
    await type('message')
    const message = findOption('Message')!
    expect(message.getAttribute('aria-disabled')).toBe('true')
    // Not the next best match: Enter would add something nobody asked for.
    expect(highlighted()).toBe('Message')
    expect(footer()).toBe(
      '“Message” ends a path, so it can’t go in the middle of a connection',
    )
    await press('Enter')
    await act(async () => message.click())
    expect(graph().nodes).toHaveLength(2)
    expect(field()).toBeTruthy()
  })

  it('keeps the branches of a Switch in step on both sides', async () => {
    await open(
      { kind: 'edge', edgeId: 'Switch-Message' },
      {
        nodes: [
          node(
            Operator.Switch,
            0,
            0,
            {},
            { conditions: [{ to: ['Message:0'] }, { to: [] }] },
          ),
          node(Operator.Message, 900, 0),
        ],
        edges: [edge(Operator.Switch, Operator.Message, 'Case 1')],
      },
    )
    await type('code')
    await press('Enter')
    const code = ofType(Operator.Code)
    expect(ofType(Operator.Switch).data.form.conditions).toEqual([
      { to: [code.id] },
      { to: [] },
    ])
    expect(links()).toEqual([
      `Switch:0 Case 1 ${code.id} end`,
      `${code.id} start Message:0 end`,
    ])
  })

  it('gives a new Switch and a new Categorize a way on', async () => {
    await open(middle, pair)
    await type('switch')
    await press('Enter')
    const branch = ofType(Operator.Switch)
    expect(links()[1]).toBe(`${branch.id} Case 1 Message:0 end`)
    expect(branch.data.form.conditions[0].to).toEqual(['Message:0'])
    await closed()

    const id = graph().edges[0].id
    await act(async () =>
      openNodePicker({ kind: 'edge', edgeId: id }, { x: 0, y: 0 }),
    )
    await type('categorize')
    await press('Enter')
    const classes = ofType(Operator.Categorize)
    const [category] = classes.data.form.items
    expect(classes.data.form.items).toHaveLength(1)
    expect(links()).toContain(`${classes.id} ${category.uuid} ${branch.id} end`)
    // A model, as for one that is added any other way.
    expect(classes.data.form.llm_id).toBe('chat-model')
  })

  it('stays inside a loop, widens it to the right and moves what follows', async () => {
    const parentId = 'Loop:0'
    const width = 500
    await open(
      { kind: 'edge', edgeId: 'Agent-CodeExec' },
      {
        nodes: [
          node(Operator.Loop, 400, 0, {
            width,
            height: 250,
            measured: { width, height: 250 },
          }),
          node(Operator.Agent, 160, 60, { parentId }),
          node(Operator.Code, 380, 60, { parentId }),
          node(Operator.Message, 900, 80),
        ],
        edges: [
          edge(Operator.Agent, Operator.Code),
          edge(Operator.Loop, Operator.Message),
        ],
      },
    )
    expect(findOption('Exit loop')).toBeTruthy()
    expect(findOption('Iteration')!.getAttribute('aria-disabled')).toBe('true')
    await type('email')
    await press('Enter')
    expect(ofType(Operator.Email).parentId).toBe(parentId)
    const loop = ofType(Operator.Loop)
    const growth = loop.width! - width
    expect(growth).toBeGreaterThan(0)
    // Its left edge stays where it was.
    expect(loop.position.x - loop.width! / 2).toBe(400 - width / 2)
    expect(ofType(Operator.Message).position.x).toBe(900 + growth)
  })

  it('says so when the edge has gone in the meantime', async () => {
    await open(middle, pair)
    await act(async () => graph().setEdges([]))
    await type('code')
    await press('Enter')
    expect(toast.error).toHaveBeenCalledOnce()
    expect(graph().nodes).toHaveLength(2)
  })
})
