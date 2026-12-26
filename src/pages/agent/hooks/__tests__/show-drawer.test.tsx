import { act, type MouseEvent } from 'react'
import { NodeChangeset, type NodeChange } from '@xyflow/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createReactHarness } from '@/components/ui/__tests__/helpers/react-harness'
import { Operator } from '../../constant'
import useGraphStore from '../../store'
import type { RAGFlowNodeType } from '../../types'
import {
  useHideFormOnSelectionElsewhere,
  useShowDrawer,
} from '../use-show-drawer'

const view = createReactHarness()
let drawer: ReturnType<typeof useShowDrawer>

function Editor() {
  // eslint-disable-next-line react-hooks/globals -- the test reads the hook
  drawer = useShowDrawer({})
  useHideFormOnSelectionElsewhere(drawer.hideFormDrawer)
  return null
}

/** What the open form shows. */
const form = () =>
  drawer.formDrawerVisible ? useGraphStore.getState().clickedNodeId : null
const change = (changes: NodeChange<RAGFlowNodeType>[]) =>
  useGraphStore.getState().onNodesChange(new NodeChangeset(changes))
const select = (...ids: string[]) =>
  act(async () => useGraphStore.getState().selectNodeIds(ids))
/** React Flow selects the node before it reports the click. */
const click = (id: string, selects = true) =>
  act(async () => {
    if (selects) useGraphStore.getState().selectNodeIds([id])
    drawer.onNodeClick(
      { target: document.body, detail: 1 } as unknown as MouseEvent,
      { id },
    )
  })

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  useGraphStore.setState({
    ...useGraphStore.getInitialState(),
    nodes: ['Message:a', 'Message:b', 'Message:c'].map((id) => ({
      id,
      position: { x: 0, y: 0 },
      data: { label: Operator.Message, name: id, form: {} },
    })) as unknown as RAGFlowNodeType[],
  })
  await view.render(<Editor />)
  await click('Message:a')
})
afterEach(async () => {
  await view.cleanup()
  useGraphStore.setState(useGraphStore.getInitialState())
  vi.unstubAllGlobals()
})

it('stays with its node while that is part of the selection, or none is', async () => {
  expect(form()).toBe('Message:a')
  await select('Message:a', 'Message:b')
  expect(form()).toBe('Message:a')
  await select()
  expect(form()).toBe('Message:a')
  await click('Message:b')
  expect(form()).toBe('Message:b')
})

it('closes when other nodes take over the selection', async () => {
  await select('Message:b')
  expect(form()).toBeNull()
  await click('Message:a')
  await select('Message:b', 'Message:c')
  expect(form()).toBeNull()
})

it('waits for the drop when another node is dragged', async () => {
  const move = (x: number, dragging: boolean) => ({
    id: 'Message:b',
    type: 'position' as const,
    position: { x, y: 0 },
    dragging,
  })
  await act(async () => {
    change([
      { id: 'Message:a', type: 'select', selected: false },
      { id: 'Message:b', type: 'select', selected: true },
      move(5, true),
    ])
    change([move(10, true)])
  })
  expect(form()).toBe('Message:a')
  await act(async () => change([move(10, false)]))
  expect(form()).toBeNull()
})

it('takes the selection along on a locked canvas, where a click selects nothing', async () => {
  await click('Message:b', false)
  expect(form()).toBe('Message:b')
  expect(
    useGraphStore
      .getState()
      .nodes.flatMap((node) => (node.selected ? node.id : [])),
  ).toEqual(['Message:b'])
})
