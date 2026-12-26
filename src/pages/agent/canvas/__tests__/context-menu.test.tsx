import { ReactFlowProvider } from '@xyflow/react'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Input } from '@/components/ui/input'
import { installFloatingDom } from '@/components/ui/__tests__/helpers/floating-dom'
import {
  byRole,
  createReactHarness,
  press,
} from '@/components/ui/__tests__/helpers/react-harness'
import { setProductLanguage } from '@/locales/i18n'
import { Operator } from '../../constant'
import useGraphStore from '../../store'
import type { RAGFlowNodeType } from '../../types'
import { clearClipboard, copySelection } from '../clipboard'
import { CanvasContextMenu } from '../context-menu'
import { duplicateCanvasNode, removeCanvasNode } from '../node/node-actions'
import { ToolBar } from '../node/toolbar'

const { render, cleanup } = createReactHarness()
let restoreDom: () => void

function graphNode(label: Operator, extra: Partial<RAGFlowNodeType> = {}) {
  return {
    id: label,
    type: 'ragNode',
    position: { x: 0, y: 0 },
    data: { label, name: label, form: {} },
    ...extra,
  } as RAGFlowNodeType
}

const nodes = [
  graphNode(Operator.Begin),
  graphNode(Operator.Message),
  graphNode(Operator.Retrieval, { deletable: false }),
  graphNode(Operator.Iteration),
  graphNode(Operator.IterationStart, { parentId: Operator.Iteration }),
]

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  restoreDom = installFloatingDom()
  await setProductLanguage('en-US')
  useGraphStore.setState({ nodes, edges: [] })
})
afterEach(async () => {
  await cleanup()
  useGraphStore.setState({ nodes: [], edges: [] })
  restoreDom()
  vi.unstubAllGlobals()
})

const pane = {
  locked: false,
  onAddNode: vi.fn(),
  onAddNote: vi.fn(),
  onPaste: vi.fn(),
  onFitView: vi.fn(),
}
const selectionChange = vi.fn()

function Flow({ onSelectionChange }: { onSelectionChange: () => void }) {
  // React Flow subscribes on this identity. Wrapping it via render={flow}
  // recreates the subscription every render and the page cannot settle.
  expect(onSelectionChange).toBe(selectionChange)
  return (
    <ReactFlowProvider>
      <div role="tree" className="react-flow">
        <div className="react-flow__pane" />
        {nodes.map(({ id }) => (
          <div
            role="treeitem"
            aria-selected={false}
            className="react-flow__node"
            data-id={id}
            key={id}
            tabIndex={0}
          >
            {id !== Operator.IterationStart && (
              <ToolBar
                id={id}
                label={id}
                showRun={id === Operator.Retrieval}
                showCopy={id === Operator.Message}
              >
                <Input aria-label={id} />
              </ToolBar>
            )}
          </div>
        ))}
      </div>
    </ReactFlowProvider>
  )
}

const target = (label: Operator) =>
  document.querySelector<HTMLElement>(`[data-id="${label}"]`)!
const contextMenu = (element: HTMLElement) =>
  act(async () => {
    element.dispatchEvent(
      new MouseEvent('contextmenu', {
        bubbles: true,
        cancelable: true,
        button: 2,
        clientX: 100,
        clientY: 40,
      }),
    )
  })

it('keeps the flow subscription stable and exposes only this node’s actions', async () => {
  const debug = vi.fn()
  await render(
    <CanvasContextMenu {...pane} onDebug={debug}>
      <Flow onSelectionChange={selectionChange} />
    </CanvasContextMenu>,
  )
  await contextMenu(target(Operator.Begin))
  await contextMenu(target(Operator.IterationStart))
  await contextMenu(target(Operator.Retrieval).querySelector('input')!)
  expect(byRole('menu')).toHaveLength(0)
  await contextMenu(target(Operator.Retrieval))
  expect(byRole('menu')[0].getAttribute('aria-label')).toBe(Operator.Retrieval)
  expect(byRole('menuitem').map((item) => item.textContent)).toEqual([
    'Debug node',
    'Delete node',
  ])
  const [run, remove] = byRole('menuitem')
  expect(remove.getAttribute('aria-disabled')).toBe('true')
  await act(async () => run.click())
  expect(debug).toHaveBeenCalledExactlyOnceWith(Operator.Retrieval)
  await vi.waitFor(() => expect(byRole('menu')).toHaveLength(0))

  const message = target(Operator.Message)
  await act(async () => message.focus())
  await press('ContextMenu', message)
  expect(byRole('menuitem').map((item) => item.textContent)).toEqual([
    'Duplicate node',
    'Delete node',
  ])
  await press('Escape', byRole('menu')[0])
  await vi.waitFor(() => expect(document.activeElement).toBe(message))
  expect(useGraphStore.getState().nodes).toHaveLength(nodes.length)
})

describe('the empty canvas', () => {
  const element = () =>
    document.querySelector<HTMLElement>('.react-flow__pane')!
  const item = (label: string) =>
    byRole('menuitem').find((entry) => entry.textContent?.startsWith(label))!
  const isDisabled = (label: string) =>
    item(label).getAttribute('aria-disabled') === 'true'
  const show = (props: Partial<typeof pane> = {}) =>
    render(
      <CanvasContextMenu {...pane} {...props} onDebug={vi.fn()}>
        <Flow onSelectionChange={selectionChange} />
      </CanvasContextMenu>,
    )
  const gone = () => vi.waitFor(() => expect(byRole('menu')).toHaveLength(0))
  beforeEach(() => {
    for (const action of [pane.onAddNode, pane.onAddNote, pane.onPaste])
      action.mockClear()
  })
  afterEach(clearClipboard)

  it('adds and pastes where it was opened', async () => {
    await show()
    await contextMenu(element())
    expect(byRole('menu')[0].getAttribute('aria-label')).toBe('Canvas')
    expect(byRole('menuitem').map((entry) => entry.textContent)).toEqual([
      'Add nodeN',
      'Add note',
      'PasteCtrl+V',
      'Select allCtrl+A',
      'Fit whole flowShift+1',
    ])
    expect(isDisabled('Paste')).toBe(true)
    await act(async () => item('Add note').click())
    await gone()
    expect(pane.onAddNote).toHaveBeenCalledExactlyOnceWith({ x: 100, y: 40 })

    useGraphStore.getState().selectNodeIds([Operator.Message])
    copySelection()
    await contextMenu(element())
    await act(async () => item('Paste').click())
    await gone()
    expect(pane.onPaste).toHaveBeenCalledExactlyOnceWith({ x: 100, y: 40 })

    await contextMenu(element())
    await act(async () => item('Select all').click())
    expect(
      useGraphStore.getState().nodes.every(({ selected }) => selected),
    ).toBe(true)
  })

  it('leaves the focus to what it opens', async () => {
    const field = document.createElement('input')
    document.body.append(field)
    await show({ onAddNode: pane.onAddNode.mockImplementation(() => {}) })
    await contextMenu(element())
    await act(async () => item('Add node').click())
    await act(async () => field.focus())
    await gone()
    expect(pane.onAddNode).toHaveBeenCalledExactlyOnceWith({ x: 100, y: 40 })
    expect(document.activeElement).toBe(field)
  })

  it('opens on a long press', async () => {
    await show()
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      const event = new Event('touchstart', { bubbles: true })
      Object.defineProperty(event, 'touches', {
        value: [{ clientX: 30, clientY: 70 }],
      })
      await act(async () => {
        element().dispatchEvent(event)
        await vi.advanceTimersByTimeAsync(600)
      })
    } finally {
      vi.useRealTimers()
    }
    await act(async () => item('Add note').click())
    expect(pane.onAddNote).toHaveBeenCalledExactlyOnceWith({ x: 30, y: 70 })
  })

  it('only looks around while the canvas is locked', async () => {
    await show({ locked: true })
    await contextMenu(element())
    for (const label of ['Add node', 'Add note', 'Paste', 'Select all'])
      expect(isDisabled(label)).toBe(true)
    expect(isDisabled('Fit whole flow')).toBe(false)
    await press('Escape', byRole('menu')[0])
    await gone()
    await contextMenu(target(Operator.Retrieval))
    expect(byRole('menuitem').map((item) => item.textContent)).toEqual([
      'Debug node',
    ])
  })
})

it('protects the entry node and deletes iteration children with the parent', () => {
  duplicateCanvasNode(Operator.Begin)
  removeCanvasNode(Operator.Begin)
  removeCanvasNode(Operator.Retrieval)
  expect(useGraphStore.getState().nodes).toHaveLength(nodes.length)
  removeCanvasNode(Operator.Iteration)
  expect(useGraphStore.getState().nodes.map((node) => node.id)).toEqual([
    Operator.Begin,
    Operator.Message,
    Operator.Retrieval,
  ])
})

it('observes a stationary touch even when the drag handler consumes it, and cancels on movement or pinch', async () => {
  await render(
    <CanvasContextMenu {...pane} onDebug={vi.fn()}>
      <Flow onSelectionChange={selectionChange} />
    </CanvasContextMenu>,
  )
  const node = target(Operator.Retrieval)
  const touch = (type: string, ...xs: number[]) => {
    const event = new Event(type, { bubbles: true })
    Object.defineProperty(event, 'touches', {
      value: xs.map((clientX) => ({ clientX, clientY: 100 })),
    })
    node.dispatchEvent(event)
  }
  node.addEventListener('touchstart', (event) => event.stopPropagation())
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  try {
    await act(async () => {
      touch('touchstart', 10)
      touch('touchmove', 41)
      await vi.advanceTimersByTimeAsync(600)
      touch('touchstart', 10)
      touch('touchstart', 10, 30)
      await vi.advanceTimersByTimeAsync(600)
      touch('touchstart', 10)
      touch('touchend')
      await vi.advanceTimersByTimeAsync(600)
    })
    expect(byRole('menu')).toHaveLength(0)
    await act(async () => {
      touch('touchstart', 10)
      await vi.advanceTimersByTimeAsync(600)
    })
    expect(byRole('menu')[0].getAttribute('aria-label')).toBe(
      Operator.Retrieval,
    )
  } finally {
    vi.useRealTimers()
  }
})
