import { act } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createReactHarness } from '@/components/ui/__tests__/helpers/react-harness'
import { setProductLanguage } from '@/locales/i18n'
import { Operator } from '../../../constant'
import useGraphStore from '../../../store'
import { DataflowTimeline } from '../components/dataflow-timeline'

const view = createReactHarness()
beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  await setProductLanguage('en-US')
  useGraphStore.setState({
    nodes: [
      {
        id: 'imported',
        position: { x: 0, y: 0 },
        data: { label: Operator.Compiler, name: 'Build knowledge' },
      },
    ],
  })
})
afterEach(async () => {
  await view.cleanup()
  useGraphStore.setState(useGraphStore.getInitialState())
  vi.unstubAllGlobals()
})

it.each([
  ['imported', 'Build knowledge', undefined, 'book-open'],
  ['imported', 'Build knowledge', 'Parser', 'file-code'],
  ['Compiler:summary', 'Summarize', undefined, 'book-open'],
  ['step:1024', 'Tokenizer', undefined, 'type'],
  ['custom-id', 'Extractor', ' TokenChunker ', 'list-tree'],
  ['END', 'Finish', 'Compiler', 'flag'],
])(
  'resolves the step glyph for %s (%s, %s)',
  async (component_id, component_name, component_type, icon) => {
    const trace = [
      { component_id, component_name, component_type, status: 'done' },
    ]
    await view.render(<DataflowTimeline loading={false} trace={trace} />)
    expect(document.querySelector('svg.lucide-' + icon)).not.toBeNull()
    expect(document.querySelector('button')?.textContent).toContain(
      component_name,
    )
  },
)

it('keeps diagnostics accessible when a step has no known operator', async () => {
  const trace = [
    {
      component_id: 'constructor:opaque',
      component_name: 'Unrecognized step',
      component_type: '__proto__',
      status: 'error',
      trace: [{ progress: 0.75, message: 'Reading pages' }],
      message: 'No pages returned',
      traces: [
        { component_id: 'tool', component_name: 'Read PDF', status: 'done' },
      ],
    },
  ]
  await view.render(<DataflowTimeline loading={false} trace={trace} />)
  expect(document.querySelector('svg.lucide-book-open')).toBeNull()
  const expand = document.querySelector('button')!
  expect(expand.textContent).toContain('75.00%')
  await act(async () => expand.click())
  expect(document.body.textContent).toContain('Reading pages')
  expect(document.body.textContent).toContain('No pages returned')
  expect(document.body.textContent).toContain('Read PDF')
})
