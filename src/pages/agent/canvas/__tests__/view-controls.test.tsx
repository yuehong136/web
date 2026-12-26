import {
  ReactFlowProvider,
  type Edge,
  type ReactFlowInstance,
} from '@xyflow/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, type ComponentProps } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  byRole,
  createReactHarness,
  press,
} from '@/components/ui/__tests__/helpers/react-harness'
import { setProductLanguage } from '@/locales/i18n'
import { AgentInstanceContext } from '../../context'
import useGraphStore from '../../store'
import type { RAGFlowNodeType } from '../../types'
import { resetCanvasState } from '../canvas-state'
import { CanvasFlow } from '../flow'
import { useViewPreferences } from '../view-preferences'
import { stubFlowLayout } from './helpers/flow-layout'

const node = (id: string, type: string, x: number) => {
  const [label] = id.split(':')
  return {
    id,
    type,
    position: { x, y: 0 },
    data: { label, name: label, form: {} },
  } as RAGFlowNodeType
}

const view = createReactHarness()
const onNodeClick = vi.fn()
const noop = () => {}
let flow: ReactFlowInstance<RAGFlowNodeType, Edge>
const onInit = (instance: typeof flow) => void (flow = instance)
const show = (
  run: Partial<ComponentProps<typeof AgentInstanceContext>['value']> = {},
) =>
  view.render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <ReactFlowProvider>
          <AgentInstanceContext
            value={{ addCanvasNode: () => () => undefined, ...run }}
          >
            <CanvasFlow
              running={false}
              onAddNode={noop}
              onAddNote={noop}
              onConnect={noop}
              onConnectStart={noop}
              onConnectEnd={noop}
              onMove={noop}
              onNodeClick={onNodeClick}
              onPaneClick={noop}
              onInit={onInit}
            />
          </AgentInstanceContext>
        </ReactFlowProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )

const settle = () => act(() => new Promise((done) => setTimeout(done, 20)))
const button = (name: string) =>
  Array.from(document.querySelectorAll<HTMLElement>('button')).find((item) =>
    item.getAttribute('aria-label')?.startsWith(name),
  )!
const click = (element: Element) =>
  act(async () => (element as HTMLElement).click())
const zoomTo = async (zoom: number) => {
  await act(async () => void flow.zoomTo(zoom))
  await settle()
}
const zoomMenu = () => document.querySelector('.canvas-controls-zoom')!
const miniMap = () => document.querySelector('.canvas-mini-map')

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  stubFlowLayout()
  await setProductLanguage('en-US')
  localStorage.clear()
  useViewPreferences.setState({ miniMap: true, formWidth: undefined })
  onNodeClick.mockClear()
  useGraphStore.setState(useGraphStore.getInitialState())
  useGraphStore
    .getState()
    .setNodes([
      node('Agent:a', 'ragNode', 0),
      node('Message:b', 'messageNode', 500),
      node('Note:0', 'noteNode', 900),
    ])
  await show()
  await settle()
})
afterEach(async () => {
  await view.cleanup()
  resetCanvasState()
  useGraphStore.setState(useGraphStore.getInitialState())
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  await setProductLanguage('zh-CN')
})

it('fits a wide flow into a small canvas', async () => {
  await click(button('Fit whole flow'))
  await settle()
  // The canvas is 200 wide, the flow more than 1000: 50% used to be the end.
  expect(flow.getZoom()).toBeLessThan(0.2)
  expect(flow.getZoom()).toBeGreaterThanOrEqual(0.1)
})

it('shows the zoom and offers where to go from there', async () => {
  await zoomTo(0.5)
  expect(zoomMenu().textContent).toBe('50%')
  expect(zoomMenu().getAttribute('aria-label')).toContain('50%')
  await click(button('Zoom in'))
  await settle()
  expect(zoomMenu().textContent).toBe('60%')

  await click(zoomMenu())
  expect(byRole('menuitem').map(({ textContent }) => textContent)).toEqual([
    '50%Shift+5',
    '100%Shift+0',
    'Fit whole flowShift+1',
    'Fit selected nodesShift+2',
  ])
  expect(byRole('menuitem')[3].getAttribute('aria-disabled')).toBe('true')
  await click(byRole('menuitem')[1])
  await settle()
  expect(flow.getZoom()).toBe(1)
})

it('keeps the zoom buttons focusable at either end', async () => {
  await zoomTo(0.1)
  expect(button('Zoom out').getAttribute('aria-disabled')).toBe('true')
  expect(button('Zoom out').hasAttribute('disabled')).toBe(false)
  await zoomTo(2)
  expect(button('Zoom out').getAttribute('aria-disabled')).toBe('false')
  expect(button('Zoom in').getAttribute('aria-disabled')).toBe('true')
})

it('says whether the canvas is locked', async () => {
  const lock = button('Lock canvas')
  expect(lock.getAttribute('aria-pressed')).toBe('false')
  await click(lock)
  expect(lock.getAttribute('aria-pressed')).toBe('true')
  await click(lock)
  expect(lock.getAttribute('aria-pressed')).toBe('false')
})

it('puts the map away and remembers it', async () => {
  await vi.waitFor(async () => {
    await settle()
    expect(miniMap()).not.toBeNull()
  })
  const toggle = button('Mini map')
  expect(toggle.getAttribute('aria-pressed')).toBe('true')
  await click(toggle)
  // It fades out first.
  expect(miniMap()).not.toBeNull()
  await act(async () => {
    // jsdom knows only one of the two names.
    for (const type of ['animationend', 'webkitAnimationEnd'])
      miniMap()?.dispatchEvent(new Event(type, { bubbles: true }))
  })
  expect(miniMap()).toBeNull()
  expect(localStorage.getItem('agent-editor-view')).toContain('"miniMap":false')
  await click(toggle)
  await settle()
  expect(miniMap()).not.toBeNull()
})

it('shows on the map how the run goes', async () => {
  await vi.waitFor(async () => {
    await settle()
    expect(document.querySelectorAll('.react-flow__minimap-node')).toHaveLength(
      3,
    )
  })
  const marked = () =>
    Array.from(document.querySelectorAll('.react-flow__minimap-node'), (item) =>
      ['is-running', 'is-success', 'is-error', 'is-note'].find((name) =>
        item.classList.contains(name),
      ),
    )
  expect(marked()).toEqual([undefined, undefined, 'is-note'])
  await show({
    currentSendLoading: true,
    successNodeIds: ['Agent:a'],
    startButNotFinishedNodeIds: ['Agent:a', 'Message:b'],
  })
  expect(marked()).toEqual(['is-running', 'is-running', 'is-note'])
  await show({ successNodeIds: ['Agent:a'], errorNodeIds: ['Message:b'] })
  expect(marked()).toEqual(['is-success', 'is-error', 'is-note'])
})

it('opens a node with Enter, like a click made without a pointer', async () => {
  const element = document.querySelector<HTMLElement>('[data-id="Agent:a"]')!
  await press('Enter', element)
  expect(onNodeClick).toHaveBeenCalledOnce()
  expect(onNodeClick.mock.lastCall![0].detail).toBe(0)
  await press('Enter', document.querySelector('[data-id="Note:0"]')!)
  expect(onNodeClick).toHaveBeenCalledOnce()
})
