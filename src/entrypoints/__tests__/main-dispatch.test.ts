import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { EmbeddedDocument } from '../embedded-document'
import { ClientRuntime } from '../runtime-selection'

const mounts = vi.hoisted(() => ({
  web: vi.fn(),
  desktop: vi.fn(),
  failure: vi.fn(),
  embedded: vi.fn(),
  SharePage: () => null,
  WidgetPage: () => null,
}))

vi.mock('@/entrypoints/web', () => ({ mountWebApplication: mounts.web }))
vi.mock('@/entrypoints/desktop', () => ({
  mountDesktopApplication: mounts.desktop,
}))
vi.mock('@/entrypoints/compatibility-failure', () => ({
  mountCompatibilityFailure: mounts.failure,
}))
vi.mock('@/entrypoints/mount-embedded-page', () => ({
  mountEmbeddedPage: mounts.embedded,
}))
vi.mock('@/pages/agent/share', () => ({ default: mounts.SharePage }))
vi.mock('@/pages/agent/share/widget', () => ({ default: mounts.WidgetPage }))

async function open(address: string) {
  window.history.replaceState(null, '', address)
  vi.resetModules()
  await import('@/main')
  await vi.dynamicImportSettled()
}

beforeEach(() => {
  for (const mount of [
    mounts.web,
    mounts.desktop,
    mounts.failure,
    mounts.embedded,
  ])
    mount.mockClear()
})

afterEach(() => {
  window.history.replaceState(null, '', '/')
})

it('mounts the application on its own addresses', async () => {
  await open('/home')

  expect(mounts.web).toHaveBeenCalledOnce()
  expect(mounts.embedded).not.toHaveBeenCalled()
})

// A server that answers an embed address with the application document
// (an older gateway rule, a fallback to index.html) must still show the page.
it('hands the share address to the share page without starting the application', async () => {
  await open('/agent/share?shared_id=a1&from=agent')

  expect(mounts.web).not.toHaveBeenCalled()
  expect(mounts.embedded).toHaveBeenCalledExactlyOnceWith(
    EmbeddedDocument.SHARE,
    mounts.SharePage,
    ClientRuntime.WEB,
  )
})

it('hands the widget address to the widget page', async () => {
  await open('/chats/widget?shared_id=a1')

  expect(mounts.web).not.toHaveBeenCalled()
  expect(mounts.embedded).toHaveBeenCalledExactlyOnceWith(
    EmbeddedDocument.WIDGET,
    mounts.WidgetPage,
    ClientRuntime.WEB,
  )
})
