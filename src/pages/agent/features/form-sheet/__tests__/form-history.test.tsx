import { act } from 'react'
import { useForm } from 'react-hook-form'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  createReactHarness,
  press,
} from '@/components/ui/__tests__/helpers/react-harness'
import { Input } from '@/components/ui/input'
import { HistoryControls } from '../../../canvas/history-controls'
import { Operator } from '../../../constant'
import {
  redo,
  startHistory,
  undo,
  useHistoryState,
} from '../../../history/graph-history'
import { useWatchFormChange } from '../../../hooks/use-watch-form-change'
import useGraphStore from '../../../store'
import type { RAGFlowNodeType } from '../../../types'
import { FormSheet } from '..'
import { FormRenderer } from '../components/form-renderer'

// The registry imports every node form; one that works like them is enough.
vi.mock('../components/form-renderer-registry', () => ({
  migratedFormRenderers: { Message: Form },
  legacyFormRenderers: {},
}))

function Form({ node }: { node?: RAGFlowNodeType }) {
  const form = useForm({
    defaultValues: { text: '', tone: 'neutral', ...node?.data.form },
  })
  useWatchFormChange(node?.id, form)
  return <Input aria-label="Text" {...form.register('text')} />
}

/** As the canvas shows the form of the clicked node. */
function OpenForm() {
  const node = useGraphStore((state) =>
    state.nodes.find(({ id }) => id === 'Message:m'),
  )
  return <FormRenderer node={node} rendererKey={Operator.Message} />
}

const field = () => document.querySelector('input')!
const stored = () => useGraphStore.getState().getNode('Message:m')?.data.form
const type = (value: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(field(), value)
    field().dispatchEvent(new Event('input', { bubbles: true }))
  })

const view = createReactHarness()
let stop: () => void
beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  useGraphStore.setState({
    ...useGraphStore.getInitialState(),
    nodes: [
      {
        id: 'Message:m',
        type: 'messageNode',
        position: { x: 0, y: 0 },
        data: { label: Operator.Message, name: 'm', form: { text: 'saved' } },
      },
    ] as unknown as RAGFlowNodeType[],
  })
  stop = startHistory()
  await view.render(<OpenForm />)
})
afterEach(async () => {
  await view.cleanup()
  stop()
  useGraphStore.setState(useGraphStore.getInitialState())
  vi.unstubAllGlobals()
})

it('shows what undo restored and never writes the undone text back', async () => {
  // Opening it changed nothing.
  expect(stored()).toEqual({ text: 'saved' })
  expect(useHistoryState.getState().canUndo).toBe(false)

  await type('new')
  await type('newer')
  expect(stored()).toMatchObject({ text: 'newer', tone: 'neutral' })
  await act(async () => void undo())
  expect(field().value).toBe('saved')
  expect(stored()).toEqual({ text: 'saved' })
  expect(useHistoryState.getState()).toMatchObject({
    canUndo: false,
    canRedo: true,
  })

  await act(async () => void redo())
  expect(field().value).toBe('newer')
  await type('newest')
  expect(stored()?.text).toBe('newest')
  await act(async () => void undo())
  expect(field().value).toBe('newer')
})

it('closes on Escape, also from the undo button beside it', async () => {
  const onClose = vi.fn()
  await view.render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <HistoryControls />
        <FormSheet
          open
          node={useGraphStore.getState().getNode('Message:m')}
          onClose={onClose}
        />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  const undoButton = document.querySelector<HTMLElement>(
    '[data-history-control]',
  )!
  await act(async () => undoButton.focus())
  await press('Escape', undoButton)
  expect(onClose).toHaveBeenCalledOnce()
})

it('keeps the field mounted while it is typed in', async () => {
  const before = field()
  await type('new')
  await type('newer')
  expect(field()).toBe(before)
})
