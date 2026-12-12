import { act, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'

/** One React root per test file; call `cleanup` in afterEach. */
export function createReactHarness() {
  let root: Root | undefined
  return {
    async render(ui: ReactNode) {
      if (!root) {
        const container = document.createElement('div')
        document.body.append(container)
        root = createRoot(container)
      }
      await act(async () => root?.render(ui))
    },
    async cleanup() {
      await act(async () => root?.unmount())
      root = undefined
      document.body.innerHTML = ''
    },
  }
}

/** jsdom does not synthesize the click a native button or link gets on Enter. */
export async function press(key: string, target = document.activeElement) {
  await act(async () => {
    const unhandled = target?.dispatchEvent(
      new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
    )
    if (
      key === 'Enter' &&
      unhandled &&
      target instanceof HTMLElement &&
      target.matches('button, a[href]')
    ) {
      target.click()
    }
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
}

export const byRole = (role: string) =>
  Array.from(document.querySelectorAll<HTMLElement>(`[role="${role}"]`))
