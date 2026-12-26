import type { Graph } from '@antv/g6'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { GraphCamera } from '../components/graph-camera'

/** A graph without a canvas: the point `offset` is in the corner. */
function fakeGraph(nodes: Record<string, [number, number]>) {
  let zoom = 1
  let offset = [0, 0]
  const graph = {
    destroyed: false,
    getZoom: () => zoom,
    getNodeData: () =>
      Object.entries(nodes).map(([id, [x, y]]) => ({
        id,
        style: { x, y },
        data: { size: 0 },
      })),
    getViewportByCanvas: ([x, y]: number[]) => [
      x * zoom + offset[0],
      y * zoom + offset[1],
    ],
    getCanvasByViewport: ([x, y]: number[]) => [
      (x - offset[0]) / zoom,
      (y - offset[1]) / zoom,
    ],
    zoomTo: (next: number, _: boolean, [x, y]: number[]) => {
      offset = [
        x - ((x - offset[0]) * next) / zoom,
        y - ((y - offset[1]) * next) / zoom,
      ]
      zoom = next
    },
    translateBy: ([x, y]: number[]) => {
      offset = [offset[0] + x, offset[1] + y]
    },
  }
  return { nodes, graph: graph as unknown as Graph }
}

let area = { left: 0, top: 0, width: 400, height: 400 }
const onScreen = (graph: Graph, [x, y]: [number, number]) => {
  const [left, top] = graph.getViewportByCanvas([x, y])
  return (
    left >= area.left &&
    left <= area.left + area.width &&
    top >= area.top &&
    top <= area.top + area.height
  )
}
const frames = (count: number) => vi.advanceTimersByTime(count * 16)

beforeEach(() => {
  area = { left: 0, top: 0, width: 400, height: 400 }
  vi.useFakeTimers({
    toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'],
  })
})
afterEach(() => vi.useRealTimers())

const setUp = (duration = 160) => {
  const { graph, nodes } = fakeGraph({ a: [-400, 0], b: [400, 0] })
  const camera = new GraphCamera(graph, {
    area: () => area,
    duration: () => duration,
  })
  return { graph, nodes, camera }
}

it('follows a graph that is still spreading out', () => {
  const { graph, nodes, camera } = setUp()
  camera.start(true)
  frames(2)
  expect(onScreen(graph, nodes.b)).toBe(true)
  nodes.b = [3000, 900]
  frames(2)
  expect(onScreen(graph, nodes.a)).toBe(true)
  expect(onScreen(graph, nodes.b)).toBe(true)
})

it('leaves the view alone once someone has moved it', () => {
  const { graph, nodes, camera } = setUp()
  camera.start(true)
  frames(2)
  camera.release()
  const before = graph.getZoom()
  nodes.b = [3000, 900]
  frames(5)
  camera.start(false)
  area = { ...area, width: 200 }
  camera.adjust()
  frames(5)
  expect(graph.getZoom()).toBe(before)
})

it('flies to an entity and lands where the entity is by then', () => {
  const { graph, nodes, camera } = setUp()
  camera.start(true)
  frames(2)
  camera.showAround(new Set(['b']))
  frames(3)
  expect(graph.getZoom()).toBeLessThan(1.25)
  nodes.b = [900, 700]
  frames(12)
  expect(graph.getZoom()).toBe(1.25)
  const [x, y] = graph.getViewportByCanvas([900, 700])
  expect(x).toBeCloseTo(200, 0)
  expect(y).toBeCloseTo(200, 0)
})

it('goes straight there with reduced motion', () => {
  const { graph, camera } = setUp(0)
  camera.start(false)
  frames(1)
  camera.showAround(new Set(['a']))
  frames(1)
  expect(graph.getZoom()).toBe(1.25)
})

it('makes room for a panel without losing its subject', () => {
  const { graph, nodes, camera } = setUp()
  camera.start(false)
  frames(2)
  area = { ...area, width: 150 }
  camera.adjust()
  frames(12)
  expect(onScreen(graph, nodes.a)).toBe(true)
  expect(onScreen(graph, nodes.b)).toBe(true)
})

it('adds up zoom steps that are pressed quickly', () => {
  const { graph, camera } = setUp()
  camera.start(false)
  frames(2)
  const before = graph.getZoom()
  camera.zoomBy(1.5)
  frames(2)
  camera.zoomBy(1.5)
  frames(14)
  expect(graph.getZoom()).toBeCloseTo(before * 2.25, 2)
})

it('hands its view and its subject over to the next camera', () => {
  const { graph, camera } = setUp()
  camera.start(false)
  camera.showAround(new Set(['b']))
  frames(14)
  const shot = camera.shot()
  const next = fakeGraph({ a: [-100, 0], b: [500, 0] })
  const follower = new GraphCamera(next.graph, {
    area: () => area,
    duration: () => 160,
    shot,
  })
  follower.start(true)
  expect(next.graph.getZoom()).toBeCloseTo(graph.getZoom(), 2)
  frames(2)
  expect(onScreen(next.graph, [500, 0])).toBe(true)
})
