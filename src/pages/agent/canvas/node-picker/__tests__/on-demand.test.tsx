import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { installFloatingDom } from '@/components/ui/__tests__/helpers/floating-dom'
import {
  createReactHarness,
  press,
} from '@/components/ui/__tests__/helpers/react-harness'
import {
  openNodePicker,
  resetCanvasState,
  useCanvasState,
  type PickerTarget,
} from '../../canvas-state'
import { NodePicker } from '..'

// The code comes once: the tests below run in this order.
const code = vi.hoisted(() => ({ arrive: () => {} }))
vi.mock('../panel', async (load) => {
  await new Promise<void>((resolve) => (code.arrive = resolve))
  return load()
})

const flow = {
  screenToFlowPosition: (point: object) => point,
  getViewport: () => ({ x: 0, y: 0, zoom: 1 }),
} as never
const onDismissDrop = vi.fn()
const onCanvasKey = vi.fn()
const view = createReactHarness()
const client = new QueryClient()
let restoreDom: () => void

const button = () => document.querySelector('button')!
const field = () => document.querySelector('input')
const picker = () => useCanvasState.getState().picker

const settle = (check: () => void) =>
  vi.waitFor(async () => {
    await act(async () => {})
    check()
  }, 20_000)

async function open(target: PickerTarget) {
  await view.render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <button type="button">Add node</button>
        <NodePicker
          flow={flow}
          addCanvasNode={() => () => undefined}
          onNodeCreated={() => {}}
          onDismissDrop={onDismissDrop}
        />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  button().focus()
  await act(async () => openNodePicker(target, { x: 10, y: 10 }))
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  restoreDom = installFloatingDom()
  window.addEventListener('keydown', onCanvasKey)
})
afterEach(async () => {
  window.removeEventListener('keydown', onCanvasKey)
  await view.cleanup()
  resetCanvasState()
  restoreDom()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

it.each([
  ['Escape', () => press('Escape', button())],
  [
    'a press elsewhere',
    () =>
      act(async () => {
        document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }))
      }),
  ],
])('gives up on %s while its code is on the way', async (_, leave) => {
  await open({ kind: 'drop', placeholderId: 'stand-in' })
  expect(picker()).not.toBeNull()
  expect(onDismissDrop).not.toHaveBeenCalled()
  await leave()
  expect(picker()).toBeNull()
  expect(onDismissDrop).toHaveBeenCalledOnce()
  // The keyboard belongs to the canvas again.
  await press('x', button())
  expect(onCanvasKey).toHaveBeenCalledOnce()
})

it('opens with what was typed while its code was on the way', async () => {
  await open({ kind: 'canvas' })
  for (const key of ['a', 'g', 'w', 'Backspace', 'Enter', 'Delete'])
    await press(key, button())
  expect(onCanvasKey).not.toHaveBeenCalled()
  expect(field()).toBeNull()

  await act(async () => code.arrive())
  await settle(() => expect(document.activeElement).toBe(field()))
  expect(field()!.value).toBe('ag')
  expect(document.querySelector('[role="option"]')?.textContent).toBe('智能体')

  await press('Escape', field()!)
  await settle(() => expect(field()).toBeNull())
  await settle(() => expect(document.activeElement).toBe(button()))

  // The next one starts empty.
  await act(async () => openNodePicker({ kind: 'canvas' }, { x: 10, y: 10 }))
  await settle(() => expect(field()?.value).toBe(''))
})
