import { act } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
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

const selectionChange = vi.fn()

function Flow({ onSelectionChange }: { onSelectionChange: () => void }) {
  // React Flow subscribes on this identity. Wrapping it via render={flow}
  // recreates the subscription every render and the page cannot settle.
  expect(onSelectionChange).toBe(selectionChange)
  return (
    <div role="tree">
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
    <CanvasContextMenu onDebug={debug}>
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
    <CanvasContextMenu onDebug={vi.fn()}>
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
