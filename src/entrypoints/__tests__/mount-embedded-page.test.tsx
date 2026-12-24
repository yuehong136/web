import { act } from 'react'
import type { Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { EmbeddedDocument } from '../embedded-document'
import { mountEmbeddedPage } from '../mount-embedded-page'
import { ClientRuntime } from '../runtime-selection'

// The page keeps its root to itself, so note it here to unmount it.
const roots = vi.hoisted((): Root[] => [])
vi.mock('react-dom/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-dom/client')>()
  return {
    ...actual,
    createRoot: (...args: Parameters<typeof actual.createRoot>) => {
      const root = actual.createRoot(...args)
      roots.push(root)
      return root
    },
  }
})

// Stylesheets and fonts of the real root; nothing here reads them.
vi.mock('@/themes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/themes')>()),
  initTheme: vi.fn(),
}))

beforeEach(() => {
  const root = document.createElement('div')
  root.id = 'root'
  const placeholder = document.createElement('p')
  placeholder.dataset.placeholder = ''
  placeholder.textContent = 'Loading'
  root.append(placeholder)
  document.body.append(root)
})

afterEach(async () => {
  // Effects that React still has queued would run after jsdom is gone and
  // fail the whole run, so finish them and unmount first.
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  await act(async () => roots.splice(0).forEach((root) => root.unmount()))
  vi.unstubAllGlobals()
  window.history.replaceState(null, '', '/')
  document.body.innerHTML = ''
  delete document.documentElement.dataset.clientRuntime
})

it('shows the page on its address, without the workbench around it', async () => {
  window.history.replaceState(null, '', '/agent/share?shared_id=a1')

  mountEmbeddedPage(EmbeddedDocument.SHARE, () => (
    <main data-shared-page>Shared agent</main>
  ))

  // The served placeholder stays until strings and route are ready.
  expect(document.querySelector('[data-placeholder]')).not.toBeNull()
  await vi.waitFor(() =>
    expect(document.querySelector('[data-shared-page]')).not.toBeNull(),
  )
  expect(document.querySelector('[data-placeholder]')).toBeNull()
  expect(document.documentElement.dataset.clientRuntime).toBe(ClientRuntime.WEB)
  // No frame of the signed-in application.
  expect(document.querySelector('[data-workbench-shell]')).toBeNull()
  expect(document.querySelector('[data-primary-navigation]')).toBeNull()
  expect(roots).toHaveLength(1)
})
