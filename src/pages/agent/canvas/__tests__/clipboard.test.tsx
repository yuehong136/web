import type { Edge } from '@xyflow/react'
import { act, Profiler, useRef } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createReactHarness } from '@/components/ui/__tests__/helpers/react-harness'
import { Input } from '@/components/ui/input'
import { toast } from '@/lib/toast'
import { NodeHandleId, Operator } from '../../constant'
import {
  startHistory,
  undo,
  useHistoryState,
} from '../../history/graph-history'
import { useCanvasShortcuts } from '../../hooks/use-canvas-shortcuts'
import useGraphStore from '../../store'
import type { RAGFlowNodeType } from '../../types'
import { duplicateNodes } from '../clipboard'
import { HistoryControls } from '../history-controls'
import { useViewPreferences } from '../view-preferences'

const node = (
  label: string,
  name: string,
  extra: Partial<RAGFlowNodeType> = {},
  form: object = {},
) =>
  ({
    id: `${label}:${name}`,
    type: 'ragNode',
    position: { x: 0, y: 0 },
    data: { label, name, form },
    ...extra,
  }) as RAGFlowNodeType
const edge = (source: string, target: string, sourceHandle = 'start') =>
  ({ id: `${source}-${target}`, source, target, sourceHandle }) as Edge

const graph = () => useGraphStore.getState()
const names = () => graph().nodes.map(({ data }) => data.name)
const named = (name: string) =>
  graph().nodes.find(({ data }) => data.name === name)!
const edgesOf = (id: string) =>
  graph().edges.flatMap(({ source, target }) =>
    source === id ? [target] : target === id ? [source] : [],
  )

const load = (nodes: RAGFlowNodeType[], edges: Edge[] = []) => {
  useGraphStore.setState({ ...useGraphStore.getInitialState(), edges })
  graph().setNodes(nodes)
}
const select = (...ids: string[]) =>
  act(() =>
    graph().setNodes(
      graph().nodes.map((item) => ({
        ...item,
        selected: ids.includes(item.id),
      })),
    ),
  )

const view = createReactHarness()
const onReplaced = vi.fn()
const onAddNode = vi.fn()
// The viewport shows the canvas at half size, moved by 100.
const flow = {
  screenToFlowPosition: ({ x, y }: { x: number; y: number }) => ({
    x: (x - 100) * 2,
    y: (y - 100) * 2,
  }),
  zoomTo: vi.fn(),
  fitView: vi.fn(),
}

function Editor({
  locked = false,
  controls = <HistoryControls locked={locked} />,
}) {
  const canvas = useRef<HTMLDivElement>(null)
  useCanvasShortcuts({
    canvas,
    flow: flow as never,
    locked,
    onAddNode,
    onReplaced,
  })
  return (
    <>
      <section tabIndex={-1} data-page>
        <div ref={canvas} tabIndex={-1} data-canvas>
          <div className="react-flow" tabIndex={-1} />
          {controls}
          <button type="button" data-in-list="">
            option
          </button>
        </div>
      </section>
      <div data-node-form="">
        <button type="button">in form</button>
        <Input aria-label="Name" />
        <div className="monaco-editor" tabIndex={-1} />
      </div>
      <header data-canvas-keys="">
        <button type="button">Save</button>
      </header>
      <button type="button" data-other-panel="">
        other panel
      </button>
    </>
  )
}

let stop: () => void
beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.spyOn(toast, 'info').mockImplementation(() => 1)
  onReplaced.mockClear()
  onAddNode.mockClear()
  flow.zoomTo.mockClear()
  flow.fitView.mockClear()
  load([
    node(Operator.Begin, 'begin'),
    node(Operator.Agent, 'Agent_0', { position: { x: 100, y: 50 } }),
    node(
      Operator.Message,
      'Message_0',
      { position: { x: 500, y: 80 } },
      { content: ['{Agent:Agent_0@content} for {begin@query}'] },
    ),
  ])
  graph().setEdges([
    edge('Begin:begin', 'Agent:Agent_0'),
    edge('Agent:Agent_0', 'Message:Message_0'),
  ])
  stop = startHistory()
  await view.render(<Editor />)
})
afterEach(async () => {
  stop()
  await view.cleanup()
  useGraphStore.setState(useGraphStore.getInitialState())
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const find = <E extends Element = HTMLElement>(selector: string) =>
  document.querySelector<E>(selector)!
function press(key: string, options: KeyboardEventInit = {}, target?: Element) {
  const event = new KeyboardEvent('keydown', {
    key,
    ctrlKey: true,
    bubbles: true,
    cancelable: true,
    ...options,
  })
  act(() => void (target ?? document.body).dispatchEvent(event))
  return event.defaultPrevented
}
const point = (x: number, y: number) =>
  find('.react-flow').dispatchEvent(
    new MouseEvent('pointermove', { bubbles: true, clientX: x, clientY: y }),
  )

it('copies several nodes with their edges and references, in one step', () => {
  select('Agent:Agent_0', 'Message:Message_0')
  expect(press('c')).toBe(true)
  expect(press('v')).toBe(true)

  expect(names()).toEqual([
    'begin',
    'Agent_0',
    'Message_0',
    'Agent_1',
    'Message_1',
  ])
  const [agent, message] = [named('Agent_1'), named('Message_1')]
  expect(agent.position).toEqual({ x: 140, y: 90 })
  expect(message.position).toEqual({ x: 540, y: 120 })
  // Only the edge between the two is copied; the reference to Begin stays.
  expect(edgesOf(agent.id)).toEqual([message.id])
  expect(message.data.form.content).toEqual([
    `{${agent.id}@content} for {begin@query}`,
  ])
  expect(named('Message_0').data.form.content[0]).toContain('Agent:Agent_0@')
  // The copy is what the next move or delete acts on.
  expect(graph().nodes.filter(({ selected }) => selected)).toEqual([
    agent,
    message,
  ])
  expect(onReplaced).toHaveBeenCalledOnce()

  // The next one lands beside it instead of on top.
  press('v')
  expect(named('Agent_2').position).toEqual({ x: 180, y: 130 })
  press('z')
  press('z')
  expect(names()).toEqual(['begin', 'Agent_0', 'Message_0'])
  expect(graph().edges).toHaveLength(2)
  expect(useHistoryState.getState().canUndo).toBe(false)
})

it('pastes at the pointer, in canvas coordinates', () => {
  select('Agent:Agent_0', 'Message:Message_0')
  point(200, 200)
  press('c')
  point(400, 300)
  press('v')
  // The middle of the top edge arrives where the pointer is.
  expect(named('Agent_1').position).toEqual({ x: 400, y: 400 })
  expect(named('Message_1').position).toEqual({ x: 800, y: 430 })
  press('v')
  expect(named('Agent_2').position).toEqual({ x: 440, y: 440 })
})

it('duplicates the selection and leaves the copied nodes alone', () => {
  select('Agent:Agent_0')
  press('c')
  select('Message:Message_0')
  expect(press('d')).toBe(true)
  expect(names()).toContain('Message_1')
  press('v')
  expect(names()).toContain('Agent_1')
})

it('selects everything but the node picker', () => {
  graph().setNodes([...graph().nodes, node(Operator.Placeholder, 'pick')])
  expect(press('a')).toBe(true)
  expect(
    graph().nodes.flatMap(({ selected, data }) => (selected ? data.name : [])),
  ).toEqual(['begin', 'Agent_0', 'Message_0'])
  expect(useHistoryState.getState().canUndo).toBe(false)
})

it('leaves shortcuts to fields, code editors, other panels and selected text', () => {
  select('Agent:Agent_0')
  press('d')
  const before = names()
  for (const target of ['input', '.monaco-editor', '[data-other-panel]'])
    expect(press('z', {}, find(target))).toBe(false)
  expect(press('z', { isComposing: true })).toBe(false)
  expect(press('z', { ctrlKey: false })).toBe(false)
  expect(press('c', { shiftKey: true })).toBe(false)
  window.getSelection()!.selectAllChildren(find('[data-other-panel]'))
  expect(press('c')).toBe(false)
  window.getSelection()!.removeAllRanges()
  expect(names()).toEqual(before)

  // A button in the node's own form still reaches the canvas, and so does Save.
  expect(press('z', {}, find('[data-node-form] button'))).toBe(true)
  expect(names()).not.toEqual(before)
  expect(press('y', {}, find('header button'))).toBe(true)
  expect(names()).toEqual(before)
  expect(press('z', {}, find('header button'))).toBe(true)
  press('z', { shiftKey: true, key: 'Z' })
  expect(names()).toEqual(before)
  press('z')
  press('y')
  expect(names()).toEqual(before)
})

it('still has the keys after a click on the empty canvas focuses the page', () => {
  select('Agent:Agent_0')
  expect(press('d', {}, find('[data-page]'))).toBe(true)
  expect(press('z', {}, find('[data-page]'))).toBe(true)
  expect(names()).not.toContain('Agent_1')
})

it('adds a node with N, at the pointer when it is over the canvas', () => {
  const add = (options: KeyboardEventInit = {}, target?: Element) =>
    press('n', { ctrlKey: false, ...options }, target)
  expect(add()).toBe(true)
  expect(onAddNode).toHaveBeenLastCalledWith(undefined)
  point(400, 300)
  expect(add({}, find('.react-flow'))).toBe(true)
  expect(onAddNode).toHaveBeenLastCalledWith({ x: 400, y: 300 })
  expect(add({}, find('[data-page]'))).toBe(true)
  expect(onAddNode).toHaveBeenCalledTimes(3)

  for (const target of [
    'input',
    '.monaco-editor',
    '[data-other-panel]',
    '[data-node-form] button',
    '[data-in-list]',
  ])
    expect(add({}, find(target))).toBe(false)
  for (const options of [
    { ctrlKey: true },
    { metaKey: true },
    { altKey: true },
    { shiftKey: true },
    { repeat: true },
    { isComposing: true },
  ])
    expect(add(options)).toBe(false)
  expect(onAddNode).toHaveBeenCalledTimes(3)
})

it('changes the view with Shift and a digit, wherever its symbol is', async () => {
  const digit = (value: number, options: KeyboardEventInit = {}, on = 'body') =>
    press(
      // As on a German keyboard, where Shift+2 is a quotation mark.
      '"',
      { ctrlKey: false, shiftKey: true, code: `Digit${value}`, ...options },
      find(on),
    )
  // Also while nothing can be edited.
  await view.render(<Editor locked />)
  expect(digit(5)).toBe(true)
  expect(flow.zoomTo.mock.lastCall?.[0]).toBe(0.5)
  expect(digit(0, {}, '.react-flow')).toBe(true)
  expect(flow.zoomTo.mock.lastCall?.[0]).toBe(1)
  expect(digit(1)).toBe(true)
  expect(flow.fitView.mock.lastCall?.[0]).not.toHaveProperty('nodes')
  act(() => useGraphStore.setState({ selectedNodeIds: ['Agent:Agent_0'] }))
  expect(digit(2)).toBe(true)
  expect(flow.fitView.mock.lastCall?.[0].nodes).toEqual([
    { id: 'Agent:Agent_0' },
  ])

  flow.zoomTo.mockClear()
  for (const target of [
    'input',
    '.monaco-editor',
    '[data-other-panel]',
    '[data-node-form] button',
  ])
    expect(digit(5, {}, target)).toBe(false)
  for (const options of [
    { shiftKey: false },
    { ctrlKey: true },
    { metaKey: true },
    { altKey: true },
    { isComposing: true },
  ])
    expect(digit(5, options)).toBe(false)
  expect(digit(3)).toBe(false)
  expect(flow.zoomTo).not.toHaveBeenCalled()
})

it('shows and hides the map with M, but not while typing', () => {
  const map = () => useViewPreferences.getState().miniMap
  const before = map()
  for (const target of ['input', '.monaco-editor', '[data-node-form] button'])
    press('m', { ctrlKey: false }, find(target))
  for (const options of [{}, { ctrlKey: false, isComposing: true }])
    press('m', options)
  expect(map()).toBe(before)
  press('m', { ctrlKey: false })
  expect(map()).toBe(!before)
  press('m', { ctrlKey: false, repeat: true })
  expect(map()).toBe(!before)
  press('m', { ctrlKey: false })
  expect(map()).toBe(before)
})

it('adds nothing to a locked canvas, and selects nothing on it', async () => {
  select('Agent:Agent_0')
  press('c')
  select()
  await view.render(<Editor locked />)
  // The browser must not take them either: it would select the whole page.
  for (const key of ['a', 'v', 'd']) expect(press(key)).toBe(true)
  expect(graph().nodes.some(({ selected }) => selected)).toBe(false)
  expect(press('n', { ctrlKey: false })).toBe(false)
  expect(onAddNode).not.toHaveBeenCalled()
  expect(names()).toHaveLength(3)
})

it('takes nothing back on a locked canvas, by key or by button', async () => {
  const buttons = () =>
    [...document.querySelectorAll<HTMLElement>('[data-history-control]')].map(
      (button) => {
        act(() => button.click())
        return button.getAttribute('aria-disabled')
      },
    )
  select('Agent:Agent_0')
  press('d')
  press('d')
  press('z')
  const before = names()
  await view.render(<Editor locked />)
  for (const [key, shiftKey] of [
    ['z', false],
    ['z', true],
    ['y', false],
  ] as const)
    expect(press(key, { shiftKey })).toBe(true)
  expect(buttons()).toEqual(['true', 'true'])
  expect(names()).toEqual(before)

  await view.render(<Editor />)
  press('z')
  expect(names()).toHaveLength(before.length - 1)
})

it('offers undo and redo as buttons that say when there is nothing to do', async () => {
  const [undoButton, redoButton] = document.querySelectorAll<HTMLElement>(
    '[data-history-control]',
  )
  expect(undoButton.getAttribute('aria-disabled')).toBe('true')
  expect(undoButton.getAttribute('aria-keyshortcuts')).toBe('Control+Z')
  expect(undoButton.getAttribute('aria-label')).toBeTruthy()
  select('Agent:Agent_0')
  press('d')
  expect(undoButton.getAttribute('aria-disabled')).toBe('false')
  await act(async () => undoButton.click())
  expect(names()).not.toContain('Agent_1')
  expect(undoButton.getAttribute('aria-disabled')).toBe('true')
  await act(async () => redoButton.click())
  expect(names()).toContain('Agent_1')
  expect(redoButton.getAttribute('aria-disabled')).toBe('true')
})

it('records steps without rendering the canvas', async () => {
  const onRender = vi.fn()
  await view.render(
    <Profiler id="canvas" onRender={onRender}>
      <Editor controls={<></>} />
    </Profiler>,
  )
  onRender.mockClear()
  for (const text of ['a', 'b', 'c']) {
    press('Shift', { ctrlKey: false })
    await act(async () => graph().updateNodeForm('Agent:Agent_0', { text }))
  }
  expect(useHistoryState.getState().canUndo).toBe(true)
  press('z')
  expect(useHistoryState.getState().canRedo).toBe(true)
  expect(onRender).not.toHaveBeenCalled()
})

it('never copies Begin and explains why', () => {
  expect(duplicateNodes(['Begin:begin'])).toBe(false)
  expect(toast.info).toHaveBeenCalledOnce()
  expect(graph().nodes).toHaveLength(3)
})

it('holds a second pipeline singleton back but pastes the rest', () => {
  load([node(Operator.Parser, 'Parser_0'), node(Operator.Extractor, 'Ex_0')])
  expect(duplicateNodes(['Parser:Parser_0', 'Extractor:Ex_0'])).toBe(true)
  expect(names()).toEqual(['Parser_0', 'Ex_0', 'Ex_1'])
  expect(toast.info).toHaveBeenCalledOnce()
})

it('copies a loop with its start and children, and a child inside its loop', () => {
  load(
    [
      node(Operator.Loop, 'Loop_0', {
        width: 500,
        height: 250,
        position: { x: 300, y: 100 },
      }),
      node(Operator.LoopStart, 'start', { parentId: 'Loop:Loop_0' }),
      node(Operator.ExitLoop, 'Exit_0', {
        parentId: 'Loop:Loop_0',
        extent: 'parent',
        position: { x: 200, y: 60 },
      }),
    ],
    [edge(`${Operator.LoopStart}:start`, 'ExitLoop:Exit_0')],
  )
  duplicateNodes(['Loop:Loop_0'])
  const loop = named('Loop_1')
  const children = graph().nodes.filter(({ parentId }) => parentId === loop.id)
  expect(children.map(({ data }) => data.label)).toEqual([
    Operator.LoopStart,
    Operator.ExitLoop,
  ])
  expect(edgesOf(children[0].id)).toEqual([children[1].id])
  expect(loop.position).toEqual({ x: 340, y: 140 })
  expect(children[1].position).toEqual({ x: 200, y: 60 })

  duplicateNodes(['ExitLoop:Exit_0'])
  expect(named('Exit_2')).toMatchObject({
    parentId: 'Loop:Loop_0',
    position: { x: 240, y: 100 },
  })
})

it('keeps the place of a child whose loop is gone, unless it needs one', () => {
  load([
    node(Operator.Loop, 'Loop_0', {
      width: 500,
      height: 250,
      position: { x: 300, y: 100 },
    }),
    node(Operator.Message, 'Message_0', {
      parentId: 'Loop:Loop_0',
      extent: 'parent',
      position: { x: 200, y: 60 },
    }),
    node(Operator.ExitLoop, 'Exit_0', { parentId: 'Loop:Loop_0' }),
  ])
  select('Message:Message_0', 'ExitLoop:Exit_0')
  press('c')
  graph().deleteNodeById('Loop:Loop_0')
  press('v')
  expect(graph().nodes).toHaveLength(1)
  const message = graph().nodes[0]
  expect(message.parentId).toBeUndefined()
  // 300 - 500 / 2 + 200 + 40 and 100 + 60 + 40
  expect(message.position).toEqual({ x: 290, y: 200 })
})

it('copies an agent with its tool node and sub-agents', () => {
  load(
    [
      node(Operator.Agent, 'Agent_0', {}, { tools: [{ id: 'search' }] }),
      node(Operator.Tool, 'Tool_0'),
      node(Operator.Agent, 'Agent_1'),
    ],
    [
      edge('Agent:Agent_0', 'Tool:Tool_0', NodeHandleId.Tool),
      edge('Agent:Agent_0', 'Agent:Agent_1', NodeHandleId.AgentBottom),
    ],
  )
  // A tool node alone is only a part of its agent.
  expect(duplicateNodes(['Tool:Tool_0'])).toBe(false)
  expect(duplicateNodes(['Agent:Agent_0'])).toBe(true)
  expect(names()).toEqual([
    'Agent_0',
    'Tool_0',
    'Agent_1',
    'Agent_2',
    'Tool_1',
    'Agent_3',
  ])
  expect(edgesOf(named('Agent_2').id)).toEqual([
    named('Tool_1').id,
    named('Agent_3').id,
  ])
  undo()
  expect(graph().nodes).toHaveLength(6)
})

it('points the branches of a copied switch only at copied nodes', () => {
  load(
    [
      node(
        Operator.Switch,
        'Switch_0',
        {},
        {
          conditions: [
            { to: ['Message:Message_0'] },
            { to: ['Message:Message_1'] },
          ],
          end_cpn_ids: ['Message:Message_1'],
        },
      ),
      node(Operator.Message, 'Message_0'),
      node(Operator.Message, 'Message_1'),
    ],
    [
      edge('Switch:Switch_0', 'Message:Message_0', 'Case 1'),
      edge('Switch:Switch_0', 'Message:Message_1', 'Case 2'),
      edge('Switch:Switch_0', 'Message:Message_1', 'end_cpn_ids'),
    ],
  )
  duplicateNodes(['Switch:Switch_0', 'Message:Message_0'])
  const form = named('Switch_1').data.form
  expect(form.conditions).toEqual([{ to: [named('Message_2').id] }, { to: [] }])
  expect(form.end_cpn_ids).toEqual([])
})
