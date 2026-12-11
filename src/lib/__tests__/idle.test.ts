import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { IDLE_WORK_MARK, whenIdle, whenSettled } from '../idle'

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('runs the task on a short timer where the browser has no idle callback', () => {
  vi.stubGlobal('requestIdleCallback', undefined)
  const task = vi.fn()

  whenIdle(task)
  expect(task).not.toHaveBeenCalled()
  vi.advanceTimersByTime(200)

  expect(task).toHaveBeenCalledOnce()
})

it('marks where idle work starts, before the task runs', () => {
  vi.stubGlobal('requestIdleCallback', undefined)
  const mark = vi.spyOn(performance, 'mark')
  const task = vi.fn()

  whenIdle(task)
  vi.advanceTimersByTime(200)

  // The perf harness splits first-load requests from warm-ups at this mark.
  expect(mark).toHaveBeenCalledExactlyOnceWith(IDLE_WORK_MARK)
  expect(mark.mock.invocationCallOrder[0]).toBeLessThan(
    task.mock.invocationCallOrder[0],
  )
})

it('sets no deadline unless one is asked for', () => {
  const requestIdle = vi.fn(() => 1)
  vi.stubGlobal('requestIdleCallback', requestIdle)
  vi.stubGlobal('cancelIdleCallback', vi.fn())

  whenIdle(vi.fn())

  expect(requestIdle).toHaveBeenCalledWith(expect.any(Function), undefined)
})

it('uses the idle callback with the timeout and cancels a task not yet run', () => {
  const requestIdle = vi.fn(() => 7)
  const cancelIdle = vi.fn()
  vi.stubGlobal('requestIdleCallback', requestIdle)
  vi.stubGlobal('cancelIdleCallback', cancelIdle)
  const task = vi.fn()

  const cancel = whenIdle(task, 1500)
  expect(requestIdle).toHaveBeenCalledWith(expect.any(Function), {
    timeout: 1500,
  })
  cancel()

  expect(cancelIdle).toHaveBeenCalledWith(7)
  expect(task).not.toHaveBeenCalled()
})

it('cancels the fallback timer', () => {
  vi.stubGlobal('requestIdleCallback', undefined)
  const task = vi.fn()

  whenIdle(task)()
  vi.advanceTimersByTime(1000)

  expect(task).not.toHaveBeenCalled()
})

/** Stands in for the browser's resource timing; `finish()` reports a resource. */
function stubResourceTiming() {
  const observers = new Set<() => void>()
  vi.stubGlobal(
    'PerformanceObserver',
    class {
      private readonly notify: () => void
      constructor(notify: () => void) {
        this.notify = notify
      }
      observe() {
        observers.add(this.notify)
      }
      disconnect() {
        observers.delete(this.notify)
      }
    },
  )
  return {
    finish: () => observers.forEach((notify) => notify()),
    watching: () => observers.size,
  }
}

const documentIs = (state: DocumentReadyState) =>
  vi.spyOn(document, 'readyState', 'get').mockReturnValue(state)

it('holds speculative work until no resource has finished for a second', () => {
  vi.stubGlobal('requestIdleCallback', undefined)
  const resources = stubResourceTiming()
  documentIs('complete')
  const task = vi.fn()

  whenSettled(task)
  vi.advanceTimersByTime(900)
  // The page is still fetching: the quiet period starts over.
  resources.finish()
  vi.advanceTimersByTime(900)
  resources.finish()
  vi.advanceTimersByTime(999)
  expect(task).not.toHaveBeenCalled()

  // Quiet for a second, then the idle moment.
  vi.advanceTimersByTime(1 + 200)
  expect(task).toHaveBeenCalledOnce()
  expect(resources.watching()).toBe(0)
})

it('waits for the document to load first', () => {
  vi.stubGlobal('requestIdleCallback', undefined)
  stubResourceTiming()
  const state = documentIs('loading')
  const task = vi.fn()

  whenSettled(task)
  vi.advanceTimersByTime(5000)
  expect(task).not.toHaveBeenCalled()

  state.mockReturnValue('complete')
  window.dispatchEvent(new Event('load'))
  vi.advanceTimersByTime(1200)
  expect(task).toHaveBeenCalledOnce()
})

it('settles on the quiet period alone where resource timing is missing', () => {
  vi.stubGlobal('requestIdleCallback', undefined)
  vi.stubGlobal('PerformanceObserver', undefined)
  documentIs('complete')
  const task = vi.fn()

  whenSettled(task)
  vi.advanceTimersByTime(1200)

  expect(task).toHaveBeenCalledOnce()
})

it('cancels speculative work at every stage', () => {
  vi.stubGlobal('requestIdleCallback', undefined)
  const resources = stubResourceTiming()
  const task = vi.fn()

  // Before the document has loaded.
  const state = documentIs('loading')
  whenSettled(task)()
  window.dispatchEvent(new Event('load'))
  vi.advanceTimersByTime(2000)

  // During the quiet period.
  state.mockReturnValue('complete')
  whenSettled(task)()
  expect(resources.watching()).toBe(0)
  vi.advanceTimersByTime(2000)

  // Settled, waiting for the idle moment.
  const cancel = whenSettled(task)
  vi.advanceTimersByTime(1000)
  cancel()
  vi.advanceTimersByTime(2000)

  expect(task).not.toHaveBeenCalled()
})
