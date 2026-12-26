import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Viewport } from '@xyflow/react'
import useGraphStore from '../../store'
import type { RAGFlowNodeType } from '../../types'
import { panDuration } from '../canvas-state'
import { fitSelection, goToNode, isInView, reveal, zoomBy } from '../viewport'

const CANVAS = { width: 800, height: 600 }

/** `x` is the middle of the node, as in the store. */
const node = (id: string, x: number, y: number, extra: object = {}) =>
  ({
    id,
    type: 'ragNode',
    position: { x, y },
    measured: { width: 200, height: 100 },
    data: { label: 'Agent', name: id, form: {} },
    ...extra,
  }) as RAGFlowNodeType

const setMotion = (value: string) =>
  document.documentElement.style.setProperty('--motion-panel', value)

// Runs on from one test to the next, so that nothing of one is still under way
// in another.
let now = 0

/** Stands still until told to arrive, as a canvas under way does. */
function createFlow(view: Viewport) {
  let target = view
  const flow = {
    getViewport: () => view,
    getZoom: () => view.zoom,
    setViewport: vi.fn((to: Viewport) => void (target = to)),
    zoomTo: vi.fn((zoom: number) => void (target = { ...target, zoom })),
    fitView: vi.fn(),
  }
  return {
    flow: flow as never,
    calls: flow,
    arrive: () => {
      now += 1000
      view = target
    },
  }
}

beforeEach(() => {
  now += 1000
  vi.spyOn(performance, 'now').mockImplementation(() => now)
  setMotion('200ms')
  useGraphStore.setState(useGraphStore.getInitialState())
  useGraphStore
    .getState()
    .setNodes([
      node('near', 400, 200),
      node('right', 750, 200),
      node('far', 3000, 2000),
      node('tall', 400, -100, { measured: { width: 200, height: 900 } }),
    ])
})
afterEach(() => {
  vi.restoreAllMocks()
  setMotion('')
  useGraphStore.setState(useGraphStore.getInitialState())
})

describe('the duration of a pan', () => {
  // The production build shortens 200ms to .2s.
  it.each([
    ['200ms', 200],
    ['.2s', 200],
    ['0s', 0],
    ['0ms', 0],
    ['', 0],
  ])('reads %j', (token, duration) => {
    setMotion(token)
    expect(panDuration()).toBeCloseTo(duration)
  })
})

describe('showing a node', () => {
  it('leaves the canvas alone when the node is in sight', () => {
    const { flow, calls } = createFlow({ x: 0, y: 0, zoom: 1 })
    reveal(flow, 'near', CANVAS, 24)
    reveal(flow, 'gone', CANVAS, 24)
    expect(calls.setViewport).not.toHaveBeenCalled()
  })

  it('pans just far enough, without zooming', () => {
    const { flow, calls } = createFlow({ x: 0, y: 0, zoom: 1 })
    reveal(flow, 'right', CANVAS, 24)
    // It reaches to 850; 24 short of the edge is 776.
    expect(calls.setViewport).toHaveBeenCalledExactlyOnceWith(
      { x: -74, y: 0, zoom: 1 },
      { duration: 200, interpolate: 'linear' },
    )
  })

  it('jumps when motion is reduced', () => {
    setMotion('0ms')
    const { flow, calls } = createFlow({ x: 0, y: 0, zoom: 1 })
    reveal(flow, 'right', CANVAS, 24)
    expect(calls.setViewport.mock.lastCall).toMatchObject([{}, { duration: 0 }])
  })

  it('shows the top of a node that is taller than the canvas', () => {
    const { flow, calls } = createFlow({ x: 0, y: 0, zoom: 1 })
    reveal(flow, 'tall', CANVAS, 24)
    expect(calls.setViewport.mock.lastCall?.[0].y).toBe(124)
  })

  it('starts from where a movement under way ends', () => {
    const { flow, calls, arrive } = createFlow({ x: 0, y: 0, zoom: 1 })
    reveal(flow, 'right', CANVAS, 24)
    // The panel took another 100 before the canvas got there.
    reveal(flow, 'right', { ...CANVAS, width: 700 }, 24)
    expect(calls.setViewport.mock.lastCall?.[0].x).toBe(-174)
    arrive()
    reveal(flow, 'right', { ...CANVAS, width: 700 }, 24)
    expect(calls.setViewport).toHaveBeenCalledTimes(2)
  })

  it('knows which nodes were panned away', () => {
    const { flow } = createFlow({ x: 0, y: 0, zoom: 1 })
    expect(isInView(flow, 'near', CANVAS)).toBe(true)
    // Partly in sight counts.
    expect(isInView(flow, 'right', CANVAS)).toBe(true)
    expect(isInView(flow, 'far', CANVAS)).toBe(false)
    expect(isInView(flow, 'gone', CANVAS)).toBe(false)
  })

  it('goes to the middle of a distant node, but never closer than 100%', () => {
    const { flow, calls } = createFlow({ x: 0, y: 0, zoom: 0.2 })
    goToNode(flow, 'far', CANVAS)
    const { x, y, zoom } = calls.setViewport.mock.lastCall![0]
    expect(zoom).toBe(1)
    expect(x + 3000).toBeCloseTo(CANVAS.width / 2)
    expect(y + 2050).toBeCloseTo(CANVAS.height / 2)
  })
})

it('adds up quick presses of the zoom buttons', () => {
  const { flow, calls, arrive } = createFlow({ x: 0, y: 0, zoom: 0.5 })
  zoomBy(flow, 1)
  zoomBy(flow, 1)
  expect(calls.zoomTo.mock.lastCall?.[0]).toBeCloseTo(0.72)
  arrive()
  zoomBy(flow, -1)
  expect(calls.zoomTo.mock.lastCall?.[0]).toBeCloseTo(0.6)
})

it('fits the selection, and nothing without one', () => {
  const { flow, calls } = createFlow({ x: 0, y: 0, zoom: 1 })
  fitSelection(flow)
  expect(calls.fitView).not.toHaveBeenCalled()
  useGraphStore.setState({ selectedNodeIds: ['near', 'far'] })
  fitSelection(flow)
  expect(calls.fitView).toHaveBeenCalledExactlyOnceWith({
    maxZoom: 1,
    nodes: [{ id: 'near' }, { id: 'far' }],
    duration: 200,
  })
})
