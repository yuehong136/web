import { ReactFlow } from '@xyflow/react'
import { act, useState } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  byRole,
  createReactHarness,
  press,
} from '@/components/ui/__tests__/helpers/react-harness'
import { installFloatingDom } from '@/components/ui/__tests__/helpers/floating-dom'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'
import useGraphStore from '../../store'
import type { RAGFlowNodeType } from '../../types'
import { escapeFromNode } from '../escape'
import { stubFlowLayout } from './helpers/flow-layout'

const { render, cleanup } = createReactHarness()
let restoreDom: () => void
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  restoreDom = installFloatingDom()
  stubFlowLayout()
  useGraphStore.setState(useGraphStore.getInitialState())
  useGraphStore.getState().setNodes([
    {
      id: 'Agent:a',
      position: { x: 0, y: 0 },
      selected: true,
      data: { label: <button type="button">Debug</button> },
    } as unknown as RAGFlowNodeType,
  ])
})
afterEach(async () => {
  await cleanup()
  useGraphStore.setState(useGraphStore.getInitialState())
  restoreDom()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function Editor({ closeForm }: { closeForm?: () => void }) {
  const { nodes, onNodesChange } = useGraphStore()
  const [panels, setPanels] = useState(['Run', 'Test'])
  return (
    <>
      <div onKeyDownCapture={(event) => escapeFromNode(event, closeForm)}>
        <ReactFlow nodes={nodes} edges={[]} onNodesChange={onNodesChange} />
      </div>
      {panels.map((name) => (
        <Sheet
          key={name}
          open
          modal={false}
          onOpenChange={() =>
            setPanels((open) => open.filter((other) => other !== name))
          }
        >
          <SheetContent initialFocus={false} finalFocus={false}>
            <SheetTitle>{name}</SheetTitle>
          </SheetContent>
        </Sheet>
      ))}
    </>
  )
}

const node = () => document.querySelector<HTMLElement>('.react-flow__node')!
const selected = () => useGraphStore.getState().getNode('Agent:a')?.selected
const open = () => byRole('dialog').map((panel) => panel.textContent)
/** One press, and the frame React Flow waits for before it drops the focus. */
const escape = async (from: HTMLElement) => {
  await press('Escape', from)
  await act(
    () =>
      new Promise<void>((resolve) => requestAnimationFrame(() => resolve())),
  )
}

it.each([
  ['the node', () => node()],
  ['a button in it', () => node().querySelector('button')!],
])(
  'closes one panel with each press on %s and then lets go of the node',
  async (_, target) => {
    await render(<Editor />)
    const element = target()
    await act(async () => element.focus())

    await escape(element)
    await vi.waitFor(() => expect(open()).toHaveLength(1))
    expect(open()[0]).toContain('Run')
    expect(selected()).toBe(true)

    await escape(element)
    await vi.waitFor(() => expect(open()).toEqual([]))
    expect(selected()).toBe(true)

    for (let presses = 0; presses < 2; presses += 1) {
      await escape(element)
      expect(selected()).toBe(false)
      expect(document.activeElement).toBe(element)
    }
  },
)

it('closes the form of the node before the panels', async () => {
  const closeForm = vi.fn()
  await render(<Editor closeForm={closeForm} />)
  await act(async () => node().focus())
  await escape(node())
  expect(closeForm).toHaveBeenCalledOnce()
  expect(open()).toHaveLength(2)
  expect(selected()).toBe(true)
})
