import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { EmbeddedDocument } from '../embedded-document'
import { mountEmbeddedPage } from '../mount-embedded-page'
import { ClientRuntime } from '../runtime-selection'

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

afterEach(() => {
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
})
