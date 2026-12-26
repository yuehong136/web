import { act, Profiler } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createReactHarness } from '@/components/ui/__tests__/helpers/react-harness'
import { setProductLanguage } from '@/locales/i18n'
import { LastRun } from '../../features/form-sheet/components/last-run'
import type { INodeData, INodeEvent } from '../../hooks/use-node-loading'
import useGraphStore from '../../store'
import { clearLastRun, followRun, useLastRun } from '../last-run'

const edge = (source: string, target: string) => ({
  id: `${source}-${target}`,
  source,
  target,
})
const start = (id: string, inputs?: INodeData['inputs']): INodeEvent => ({
  event: 'node_started',
  data: { component_id: id, component_type: 'Agent', inputs },
})
const finish = (id: string, data: INodeData = {}): INodeEvent => ({
  event: 'node_finished',
  data: { component_id: id, component_type: 'Agent', ...data },
})
const setEdges = (...edges: ReturnType<typeof edge>[]) =>
  useGraphStore.setState({ edges })
const taken = () => [...useLastRun.getState().taken].sort()

const view = createReactHarness()
beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  await setProductLanguage('en-US')
})
afterEach(async () => {
  await view.cleanup()
  clearLastRun()
  useGraphStore.setState(useGraphStore.getInitialState())
  vi.unstubAllGlobals()
})

it('marks the branch a choosing node went on with, not its neighbour', () => {
  // `reply` also follows from `refund`, so it runs either way.
  setEdges(
    edge('begin', 'sort'),
    edge('sort', 'refund'),
    edge('sort', 'reply'),
    edge('refund', 'reply'),
  )
  followRun(
    [
      start('begin'),
      finish('begin'),
      start('sort'),
      finish('sort', { outputs: { _next: ['refund'] } }),
      start('refund'),
      finish('refund'),
      start('reply'),
      finish('reply'),
    ],
    false,
  )
  expect(taken()).toEqual(['begin-sort', 'refund-reply', 'sort-refund'])
})

it('marks the way to a reply that streams while the model still writes', () => {
  setEdges(edge('agent', 'reply'), edge('agent', 'never'))
  const events = [start('agent'), start('reply')]
  followRun(events, true)
  expect(taken()).toEqual(['agent-reply'])
  followRun([...events, finish('agent'), finish('reply')], false)
  expect(taken()).toEqual(['agent-reply'])
})

it('keeps the marks when the graph is edited, and drops them with the run', () => {
  setEdges(edge('a', 'b'))
  const events = [start('a'), finish('a'), start('b')]
  followRun(events, true)
  setEdges(edge('a', 'b'), edge('b', 'c'))
  followRun([...events, finish('b'), start('c')], false)
  expect(taken()).toEqual(['a-b'])

  // A new run starts over, also when nothing was reported in between.
  followRun([start('b')], true)
  expect(taken()).toEqual([])
  expect(Object.keys(useLastRun.getState().events)).toEqual(['b'])

  // Reset.
  followRun([], false)
  expect(useLastRun.getState()).toEqual(useLastRun.getInitialState())
})

it('shows the last round of the node, and renders for its own events only', async () => {
  const renders = vi.fn()
  await view.render(
    <Profiler id="last-run" onRender={renders}>
      <LastRun nodeId="agent" />
    </Profiler>,
  )
  expect(document.querySelector('[data-last-run]')).toBeNull()

  const events = [
    start('agent', { query: 'first' }),
    finish('agent', { outputs: { content: 'one' }, elapsed_time: 1 }),
    start('agent', { query: 'second' }),
  ]
  await act(async () => followRun(events, true))
  const section = () => document.querySelector('[data-last-run]')!
  expect(section().getAttribute('data-last-run')).toBe('loading')
  const before = renders.mock.calls.length
  await act(async () => followRun([...events, start('other')], true))
  expect(renders.mock.calls.length).toBe(before)

  await act(async () =>
    followRun(
      [
        ...events,
        start('other'),
        finish('agent', {
          inputs: { query: 'second' },
          outputs: { content: 'x'.repeat(5000), _created_time: 42 },
          elapsed_time: 0.25,
        }),
      ],
      false,
    ),
  )
  expect(section().textContent).toContain('Completed')
  expect(section().textContent).toContain('0.25s')
  await act(async () => section().querySelector('button')!.click())
  const text = () => section().textContent!
  expect(text()).toContain('ran 2 times')
  expect(text()).toContain('second')
  expect(text()).not.toContain('first')
  expect(text()).not.toContain('_created_time')

  expect(text().length).toBeLessThan(1000)
  const more = [...section().querySelectorAll('button')].at(-1)!
  expect(more.getAttribute('aria-expanded')).toBe('false')
  await act(async () => more.click())
  expect(text()).toContain('x'.repeat(5000))
  expect(more.textContent).toBe('Show less')
})

it('opens by itself on a failure', async () => {
  await view.render(<LastRun nodeId="agent" />)
  await act(async () =>
    followRun(
      [start('agent'), finish('agent', { error: 'Model unavailable' })],
      false,
    ),
  )
  expect(document.body.textContent).toContain('Model unavailable')
  expect(
    document
      .querySelector('[data-last-run] button')
      ?.getAttribute('aria-expanded'),
  ).toBe('true')
})
