import { act, Profiler, useRef, type ReactNode } from 'react'
import { NodeChangeset } from '@xyflow/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createReactHarness } from '@/components/ui/__tests__/helpers/react-harness'
import useGraphStore from '../../store'
import type { RAGFlowNodeType } from '../../types'
import { useMoveNote } from '../use-move-note'
import { useWatchAgentChange } from '../use-watch-agent-change'

const { saveGraph, flow } = vi.hoisted(() => ({
  saveGraph: vi.fn(async () => ({ update_time: 1 })),
  flow: { id: 'agent-1', title: 'Agent' },
}))
vi.mock('react-router', () => ({ useParams: () => ({ id: 'agent-1' }) }))
vi.mock('../use-save-graph', () => ({ useSaveGraph: () => ({ saveGraph }) }))
vi.mock('../use-fetch-data', () => ({
  useFetchAgent: () => ({ data: flow }),
}))

const nodes = [
  { id: 'a', position: { x: 0, y: 0 }, data: { label: 'Message', name: 'a' } },
] as unknown as RAGFlowNodeType[]
const drag = (x: number) =>
  act(async () =>
    useGraphStore
      .getState()
      .onNodesChange(
        new NodeChangeset([
          { id: 'a', type: 'position', position: { x, y: 0 } },
        ]),
      ),
  )
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

const view = createReactHarness()
let renders = 0
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.useFakeTimers()
  saveGraph.mockClear()
  renders = 0
  useGraphStore.setState({ nodes, edges: [] })
})
afterEach(async () => {
  await view.cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

/** Renders with every render of `children` counted. */
const renderCounted = (children: ReactNode) =>
  view.render(
    <Profiler id="hook" onRender={() => void (renders += 1)}>
      {children}
    </Profiler>,
  )

function Editor() {
  const hydrated = useRef({ id: 'agent-1', nodes, edges: [] })
  useWatchAgentChange(hydrated as never)
  return null
}

it('saves 20 s after the last change, without rendering on each change', async () => {
  await renderCounted(<Editor />)
  const initial = renders

  for (let step = 1; step <= 10; step += 1) {
    await drag(step)
    await wait(3000)
  }
  expect(renders).toBe(initial)
  expect(saveGraph).not.toHaveBeenCalled()

  await wait(16_900)
  expect(saveGraph).not.toHaveBeenCalled()
  await wait(100)
  expect(saveGraph).toHaveBeenCalledExactlyOnceWith('Agent', { autosave: true })
})

it('does not save an unchanged graph, nor after leaving the page', async () => {
  await renderCounted(<Editor />)
  await wait(20_000)
  expect(saveGraph).not.toHaveBeenCalled()

  await drag(1)
  await view.cleanup()
  await wait(40_000)
  expect(saveGraph).not.toHaveBeenCalled()
})

function Notes() {
  const { ref, showImage, hideImage, imgVisible } = useMoveNote()
  return (
    <>
      <button id="note" aria-label="Show image" onClick={showImage} />
      <button id="place" aria-label="Hide image" onClick={hideImage} />
      <div ref={ref} data-visible={imgVisible} />
    </>
  )
}

it('moves the note icon with the pointer without rendering', async () => {
  await renderCounted(<Notes />)
  const icon = document.querySelector<HTMLElement>('[data-visible]')!
  const mouse = (target: EventTarget, type: string, x: number, y: number) =>
    act(async () => {
      target.dispatchEvent(
        new MouseEvent(type, {
          bubbles: true,
          detail: 1,
          clientX: x,
          clientY: y,
        }),
      )
    })

  await mouse(window, 'mousemove', 500, 500)
  expect(renders).toBe(1)
  expect(icon.style.top).toBe('')

  await mouse(document.querySelector('#note')!, 'click', 100, 200)
  expect(icon.dataset.visible).toBe('true')
  expect([icon.style.left, icon.style.top]).toEqual(['112px', '212px'])

  const placing = renders
  await mouse(window, 'mousemove', 300, 400)
  expect([icon.style.left, icon.style.top]).toEqual(['312px', '412px'])
  expect(renders).toBe(placing)

  await mouse(document.querySelector('#place')!, 'click', 300, 400)
  await mouse(window, 'mousemove', 1, 1)
  expect(icon.style.left).toBe('312px')
})

it('gives up placing a note on Escape', async () => {
  await view.render(<Notes />)
  const icon = document.querySelector<HTMLElement>('[data-visible]')!
  await act(async () => document.querySelector<HTMLElement>('#note')!.click())
  expect(icon.dataset.visible).toBe('true')
  await act(async () => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
  })
  expect(icon.dataset.visible).toBe('false')
})

it('never autosaves the empty graph between canvas hydrations', async () => {
  await renderCounted(<Editor />)
  await act(async () => useGraphStore.setState({ nodes: [], edges: [] }))
  await wait(40_000)
  expect(saveGraph).not.toHaveBeenCalled()
})
