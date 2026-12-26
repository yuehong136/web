import { act, useState, type ComponentProps } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createReactHarness } from '@/components/ui/__tests__/helpers/react-harness'
import useGraphStore from '../../store'
import type { RAGFlowNodeType } from '../../types'
import { ClickedNodeForm, RuntimeWorkbench, warmCanvasPanels } from '../panels'

const loaded = vi.hoisted(() => [] as string[])
vi.mock('../../features/form-sheet', () => {
  loaded.push('form')
  return {
    FormSheet: ({ node }: { node?: RAGFlowNodeType }) => (
      <p>form of {node?.data.name}</p>
    ),
  }
})
vi.mock('../../features/runtime-workbench', () => {
  loaded.push('runtime')
  function RuntimeWorkbench({ open }: { open: boolean }) {
    const [draft, setDraft] = useState('')
    return (
      <input
        aria-label="draft"
        hidden={!open}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
      />
    )
  }
  return { RuntimeWorkbench }
})
vi.mock('../../features/pipeline-workbench', () => {
  loaded.push('pipeline')
  return { PipelineWorkbench: () => null }
})
vi.mock('../../features/form-sheet/components/single-step-debug-sheet', () => {
  loaded.push('debug')
  return { SingleStepDebugSheet: () => null }
})

vi.mock('../node-picker/panel', () => {
  loaded.push('picker')
  return { NodePickerPanel: () => null }
})

const text = () => document.body.textContent
const draft = () => document.querySelector<HTMLInputElement>('input')

const view = createReactHarness()
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('requestIdleCallback', (run: () => void) => setTimeout(run))
  vi.stubGlobal('cancelIdleCallback', clearTimeout)
})
afterEach(async () => {
  await view.cleanup()
  vi.unstubAllGlobals()
})

it('loads a workbench when it first opens and keeps its draft when closed', async () => {
  const props = {} as ComponentProps<typeof RuntimeWorkbench>
  await view.render(<RuntimeWorkbench {...props} open={false} />)
  expect(loaded).toEqual([])
  expect(document.body.firstElementChild?.childElementCount).toBe(0)

  await view.render(<RuntimeWorkbench {...props} open />)
  await vi.waitFor(() => expect(draft()).not.toBeNull())
  await act(async () => {
    const input = draft()!
    const { set } = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!
    set!.call(input, 'unsent')
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })

  await view.render(<RuntimeWorkbench {...props} open={false} />)
  await view.render(<RuntimeWorkbench {...props} open />)
  expect(draft()?.value).toBe('unsent')
})

it('warms the panels of the open mode one after another, until stopped', async () => {
  loaded.length = 0
  warmCanvasPanels('pipeline')()
  await new Promise((resolve) => setTimeout(resolve, 50))
  expect(loaded).toEqual(['picker'])

  warmCanvasPanels('pipeline')
  await vi.waitFor(() =>
    expect(loaded).toEqual(['picker', 'form', 'pipeline', 'debug']),
  )
})

it('draws the open node form again when the node is renamed', async () => {
  const node = {
    id: 'a',
    position: { x: 0, y: 0 },
    data: { label: 'Message', name: 'First', form: {} },
  } as unknown as RAGFlowNodeType
  useGraphStore.setState({ nodes: [node], edges: [], clickedNodeId: 'a' })

  await view.render(<ClickedNodeForm open onClose={() => {}} />)
  await vi.waitFor(() => expect(text()).toBe('form of First'))

  await act(async () => useGraphStore.getState().updateNodeName('a', 'Second'))
  expect(text()).toBe('form of Second')
})
