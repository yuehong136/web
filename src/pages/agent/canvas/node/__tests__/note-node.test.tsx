import { ReactFlow, ReactFlowProvider } from '@xyflow/react'
import { act } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createReactHarness } from '@/components/ui/__tests__/helpers/react-harness'
import { setProductLanguage } from '@/locales/i18n'
import { Operator } from '../../../constant'
import { redo, startHistory, undo } from '../../../history/graph-history'
import useGraphStore from '../../../store'
import type { INoteNode } from '../../../types'
import { useCanvasState } from '../../canvas-state'
import { NoteNode } from '../note-node'

const { render, cleanup } = createReactHarness()
const note = (name: string): INoteNode => ({
  id: 'Note:' + name,
  type: 'noteNode',
  position: { x: 0, y: 0 },
  data: { label: Operator.Note, name, form: { text: name + ' details' } },
  selected: true,
})
const notes = [note('First'), note('Second')]
const names = () => useGraphStore.getState().nodes.map(({ data }) => data.name)
const nodeTypes = { noteNode: NoteNode }
let stop: () => void

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  await setProductLanguage('en-US')
  useGraphStore.getState().setNodes(notes)
  stop = startHistory()
})

afterEach(async () => {
  await cleanup()
  stop()
  useGraphStore.setState(useGraphStore.getInitialState())
  useCanvasState.setState(useCanvasState.getInitialState())
  vi.unstubAllGlobals()
  await setProductLanguage('zh-CN')
})

const mount = (locked = false) =>
  render(
    <ReactFlowProvider>
      <ReactFlow
        nodes={notes}
        edges={[]}
        nodeTypes={nodeTypes}
        nodesDraggable={!locked}
        nodesConnectable={!locked}
        elementsSelectable={!locked}
      />
    </ReactFlowProvider>,
  )

it('deletes only the targeted note and retains its text across undo and redo', async () => {
  await mount()
  const first = document.querySelector('[data-id="Note:First"]')!
  expect(first.querySelector('[data-play]')).toBeNull()
  const remove = first.querySelector<HTMLButtonElement>(
    '[data-node-toolbar] button[title="Delete node"]',
  )!
  expect(remove.type).toBe('button')
  await act(async () => remove.click())
  expect(names()).toEqual(['Second'])
  act(() => undo())
  expect(names()).toEqual(['First', 'Second'])
  expect(useGraphStore.getState().getNode(notes[0].id)?.data.form).toEqual({
    text: 'First details',
  })
  act(() => redo())
  expect(names()).toEqual(['Second'])
})

it('shows the text without mutation controls on a locked canvas', async () => {
  await mount(true)
  expect(document.body.textContent).toContain('First details')
  expect(document.querySelector('[data-node-toolbar]')).toBeNull()
  const title = document.querySelector('[data-note-title]')!
  await act(async () => {
    title.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
  })
  expect(document.querySelector('[data-note-editor]')).toBeNull()
  expect(names()).toEqual(['First', 'Second'])
})
