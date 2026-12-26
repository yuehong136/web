import { ReactFlowProvider, type Edge } from '@xyflow/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  createReactHarness,
  press as pressKey,
} from '@/components/ui/__tests__/helpers/react-harness'
import i18n, { setProductLanguage } from '@/locales/i18n'
import { resetDraft, savedGraph, isDraftDirty } from '../../draft'
import {
  startHistory,
  undo,
  useHistoryState,
} from '../../history/graph-history'
import useGraphStore from '../../store'
import type { RAGFlowNodeType } from '../../types'
import {
  editNote,
  focusEdge,
  resetCanvasState,
  useCanvasState,
} from '../canvas-state'
import { CanvasFlow } from '../flow'
import { stubFlowLayout } from './helpers/flow-layout'

const NOTE = 'Note:0'
const node = (
  id: string,
  type: string,
  x: number,
  form: object = {},
  extra: Partial<RAGFlowNodeType> = {},
) => {
  const [label] = id.split(':')
  return {
    id,
    type,
    position: { x, y: 0 },
    data: { label, name: label, form },
    ...extra,
  } as RAGFlowNodeType
}

const graph = () => useGraphStore.getState()
const note = () => graph().getNode(NOTE)!
const noop = () => {}

const view = createReactHarness()
let stop: () => void
let layout: ReturnType<typeof stubFlowLayout>

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  layout = stubFlowLayout()
  vi.spyOn(document, 'hasFocus').mockReturnValue(true)
  await setProductLanguage('en-US')

  const nodes = [
    node('Agent:a', 'ragNode', 0),
    node('Message:b', 'messageNode', 500),
    node(NOTE, 'noteNode', 0, { text: 'Check the **prompt**' }),
  ]
  const edges = [
    {
      id: 'a-b',
      source: 'Agent:a',
      target: 'Message:b',
      sourceHandle: 'start',
      targetHandle: 'end',
      type: 'buttonEdge',
    },
  ] as Edge[]
  useGraphStore.setState({ ...useGraphStore.getInitialState(), edges })
  graph().setNodes(nodes)
  savedGraph.current = { id: 'a1', nodes: graph().nodes, edges }
  stop = startHistory()
  await view.render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <ReactFlowProvider>
          <CanvasFlow
            running={false}
            onAddNode={noop}
            onAddNote={noop}
            onConnect={noop}
            onConnectStart={noop}
            onConnectEnd={noop}
            onMove={noop}
            onNodeClick={noop}
            onPaneClick={noop}
            onInit={noop}
          />
        </ReactFlowProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  await act(() => new Promise((resolve) => setTimeout(resolve)))
})
afterEach(async () => {
  await view.cleanup()
  stop()
  resetCanvasState()
  resetDraft()
  useGraphStore.setState(useGraphStore.getInitialState())
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  await setProductLanguage('zh-CN')
})

const find = <E extends Element = HTMLElement>(selector: string) =>
  document.querySelector<E>(selector)!
const noteElement = () => find(`.react-flow__node[data-id="${NOTE}"]`)
const title = () => find<HTMLInputElement>('[data-note-editor] input')
const text = () => find<HTMLTextAreaElement>('[data-note-editor] textarea')
const focus = (element: Element) =>
  act(async () => (element as HTMLElement).focus())
const click = (element: Element) =>
  act(async () => (element as HTMLElement).click())
const doubleClick = (element: Element) =>
  act(async () => {
    element.dispatchEvent(
      new MouseEvent('dblclick', { bubbles: true, cancelable: true }),
    )
  })

it('has nothing to save or undo before anybody touched it', () => {
  expect(noteElement().style.visibility).toBe('visible')
  expect(note().measured).toEqual({ width: 200, height: 100 })
  expect(isDraftDirty()).toBe(false)
  expect(useHistoryState.getState().canUndo).toBe(false)
})

it('deletes what is selected, but nothing on a locked canvas', async () => {
  const press = () => pressKey('Delete', find('.react-flow__pane'))
  await act(async () => graph().selectNodeIds([NOTE, 'Agent:a']))
  await click(find('.react-flow__controls-interactive'))
  await press()
  expect(graph().nodes).toHaveLength(3)
  await click(find('.react-flow__controls-interactive'))
  await press()
  expect(graph().nodes.map(({ id }) => id)).toEqual(['Message:b'])
})

it('offers no way to change a node of a locked canvas', async () => {
  const agent = () => find('.react-flow__node[data-id="Agent:a"]')
  const labels = () =>
    [
      ...agent().querySelectorAll<HTMLElement>('[data-node-toolbar] button'),
    ].map(({ title }) => title)
  const open = () => agent().querySelectorAll('.react-flow__handle.connectable')
  const plus = () => agent().querySelectorAll('.react-flow__handle svg')
  const lock = () => click(find('.react-flow__controls-interactive'))
  expect(labels()).toEqual(['Debug node', 'Duplicate node', 'Delete node'])
  expect(open()).toHaveLength(2)
  expect(plus()).toHaveLength(1)
  const [, add] = open()
  await lock()
  expect(labels()).toEqual(['Debug node'])
  expect(open()).toHaveLength(0)
  expect(plus()).toHaveLength(0)
  await click(add)
  expect(useCanvasState.getState().picker).toBeNull()

  await lock()
  expect(labels()).toEqual(['Debug node', 'Duplicate node', 'Delete node'])
  expect(open()).toHaveLength(2)
  expect(plus()).toHaveLength(1)
})

describe('a note', () => {
  it('opens on a double click and keeps both fields as one step', async () => {
    await doubleClick(noteElement().querySelector('section')!)
    expect(document.activeElement).toBe(text())
    expect(text().value).toBe('Check the **prompt**')
    text().value = 'Ask *twice*'
    title().value = '  Reminder '
    // Between its own fields nothing is decided yet.
    await focus(title())
    expect(note().data.name).toBe('Note')

    await pressKey('Escape', title())
    expect(find('[data-note-editor]')).toBeNull()
    expect(document.activeElement).toBe(noteElement())
    expect(note().data).toMatchObject({
      name: 'Reminder',
      form: { text: 'Ask *twice*' },
    })
    expect(isDraftDirty()).toBe(true)

    act(() => undo())
    expect(note().data).toMatchObject({
      name: 'Note',
      form: { text: 'Check the **prompt**' },
    })
    expect(useHistoryState.getState().canUndo).toBe(false)
  })

  it('opens on Enter, starts with the title when that is what was clicked', async () => {
    await focus(noteElement())
    await pressKey('Enter', noteElement())
    expect(document.activeElement).toBe(text())
    await pressKey('Escape', text())
    await doubleClick(find('[data-note-title]'))
    expect(document.activeElement).toBe(title())
    // On to the text, as in any other form that has two fields.
    await pressKey('Enter', title())
    expect(document.activeElement).toBe(text())
  })

  it('keeps a click elsewhere, and leaves a note alone that did not change', async () => {
    await act(async () => editNote(NOTE))
    title().value = ' '
    await act(async () => text().blur())
    expect(note().data.name).toBe('Note')
    expect(useCanvasState.getState().editingNoteId).toBe('')
    expect(isDraftDirty()).toBe(false)
    expect(useHistoryState.getState().canUndo).toBe(false)
  })

  it('keeps what was typed when the window loses the focus, and stays open', async () => {
    await act(async () => editNote(NOTE))
    text().value = 'half a thought'
    vi.mocked(document.hasFocus).mockReturnValue(false)
    await act(async () => text().blur())
    expect(note().data.form.text).toBe('half a thought')
    expect(text()).not.toBeNull()
  })

  it('leaves keys to the field: nothing is deleted, no word is cut short', async () => {
    await act(async () => graph().selectNodeIds([NOTE]))
    await act(async () => editNote(NOTE))
    for (const key of ['Backspace', 'Delete', 'n']) await pressKey(key, text())
    expect(graph().nodes).toHaveLength(3)
    await act(async () => {
      text().dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'Escape',
          bubbles: true,
          isComposing: true,
        }),
      )
    })
    expect(text()).not.toBeNull()
    for (const field of [title(), text()])
      expect(field.closest('.nodrag.nopan.nowheel.nokey')).not.toBeNull()
  })

  it('counts a resize as an edit, but not a new measurement', async () => {
    const setSize = (resizing?: boolean) =>
      act(async () =>
        graph().setNodes(
          graph().nodes.map((item) =>
            item.id === NOTE
              ? { ...item, width: 320, height: 180, resizing }
              : item,
          ),
        ),
      )
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(140)
    await layout.resize(noteElement())
    expect(note().measured?.height).toBe(140)
    expect(isDraftDirty()).toBe(false)
    await setSize(false)
    expect(isDraftDirty()).toBe(true)
  })

  it('offers the same actions as a node, and only looks when locked', async () => {
    const labels = () =>
      [...noteElement().querySelectorAll('[data-node-toolbar] button')].map(
        (button) => button.getAttribute('aria-label'),
      )
    await act(async () => graph().selectNodeIds([NOTE]))
    expect(labels()).toHaveLength(2)
    expect(
      noteElement().querySelector('.react-flow__resize-control'),
    ).toBeTruthy()

    await click(find('.react-flow__controls-interactive'))
    expect(labels()).toHaveLength(0)
    expect(
      noteElement().querySelector('.react-flow__resize-control'),
    ).toBeNull()
    await doubleClick(noteElement().querySelector('section')!)
    await pressKey('Enter', noteElement())
    await act(async () => editNote(NOTE))
    expect(find('[data-note-editor]')).toBeNull()
    for (const key of ['addNode', 'addNote'] as const)
      expect(
        find<HTMLButtonElement>(
          `[aria-label="${i18n.t(`agent.canvas.menu.${key}`)}"]`,
        ).disabled,
      ).toBe(true)
  })
})

describe('an edge', () => {
  const edge = () => find<SVGGElement>('.react-flow__edge[data-id="a-b"]')
  const tools = () => [
    ...document.querySelectorAll<HTMLElement>(
      '.react-flow__edge-toolbar button',
    ),
  ]

  it('shows its tools to the mouse and to the keyboard, in reading order', async () => {
    expect(tools()).toHaveLength(0)
    await act(async () =>
      graph().onEdgeMouseEnter!({} as never, { id: 'a-b' } as Edge),
    )
    expect(tools().map((button) => button.getAttribute('aria-label'))).toEqual([
      'Insert a node here',
      i18n.t('agent.canvas.deleteEdge'),
    ])
    await act(async () =>
      graph().onEdgeMouseLeave!({} as never, { id: 'a-b' } as Edge),
    )
    expect(tools()).toHaveLength(0)

    await act(async () => edge().focus())
    const [insert, remove] = tools()
    await pressKey('Tab', edge())
    expect(document.activeElement).toBe(insert)
    await focus(remove)
    expect(tools()).toHaveLength(2)
    // The next stop is the next edge, which the browser finds from here.
    await pressKey('Tab', remove)
    expect(document.activeElement).toBe(edge())
  })

  it('goes on from its start when the keyboard deletes it', async () => {
    // As the picker hands the focus back while the page is being updated.
    await act(async () => focusEdge('a-b'))
    expect(document.activeElement).toBe(edge())
    expect(tools()).toHaveLength(2)
    await click(tools()[1])
    expect(edge()).toBeNull()
    expect(document.activeElement).toBe(
      find('.react-flow__node[data-id="Agent:a"]'),
    )
  })

  it('opens the picker from "+" without selecting the edge', async () => {
    await act(async () => edge().focus())
    const [insert] = tools()
    await focus(insert)
    await pressKey('Enter', insert)
    expect(useCanvasState.getState().picker?.target).toEqual({
      kind: 'edge',
      edgeId: 'a-b',
    })
    expect(graph().edges[0].selected).toBeFalsy()
    // Its tools stay in place while the picker is open.
    await act(async () => insert.blur())
    expect(tools()).toHaveLength(2)
  })

  it('has no tools while the canvas is locked, or on the way to a tool', async () => {
    await act(async () => edge().focus())
    await click(find('.react-flow__controls-interactive'))
    expect(tools()).toHaveLength(0)
    await click(find('.react-flow__controls-interactive'))
    await act(async () => edge().focus())
    expect(tools()).toHaveLength(2)
    await act(async () =>
      graph().setEdges(
        graph().edges.map((item) => ({ ...item, sourceHandle: 'tool' })),
      ),
    )
    expect(tools()).toHaveLength(0)
  })
})
