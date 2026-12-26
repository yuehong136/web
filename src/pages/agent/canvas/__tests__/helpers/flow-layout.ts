import { act } from 'react'
import { vi } from 'vitest'

/** jsdom has no layout. Every element is 200 × 100, and React Flow hears of it
 * as from a browser: until then a node is hidden. Undone by
 * `vi.restoreAllMocks()` and `vi.unstubAllGlobals()`. */
export function stubFlowLayout() {
  const observers = new Set<{ report: (target: Element) => void }>()
  vi.stubGlobal(
    'ResizeObserver',
    class {
      targets = new Set<Element>()
      constructor(private callback: ResizeObserverCallback) {
        observers.add(this)
      }
      report(target: Element) {
        if (this.targets.has(target))
          this.callback([{ target } as ResizeObserverEntry], this as never)
      }
      observe(target: Element) {
        this.targets.add(target)
        queueMicrotask(() => this.report(target))
      }
      unobserve(target: Element) {
        this.targets.delete(target)
      }
      disconnect() {
        this.targets.clear()
      }
    },
  )
  vi.stubGlobal(
    'DOMMatrixReadOnly',
    class {
      m22 = 1
    },
  )
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(200)
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(100)
  return {
    resize: (target: Element) =>
      act(async () => observers.forEach((observer) => observer.report(target))),
  }
}
