import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { skillCoreAPI } from '@/api/skill-core'
import { skillCoreKeys } from '@/hooks/use-skill-core-request'
import { changeLanguage } from '@/locales/i18n'
import { CoreDetailPage } from '../core/core-detail-page'

const folder = (id: string, name: string) => ({ id, name, type: 'folder' })
/** What each folder holds now; a test takes away what a colleague deleted. */
let files: Record<string, ReturnType<typeof folder>[]>
let client: QueryClient
let root: Root
let container: HTMLDivElement

beforeEach(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  vi.stubGlobal('matchMedia', () =>
    Object.assign(new EventTarget(), { matches: false }),
  )
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  await changeLanguage('en-US')
  files = {
    root: [folder('hero', 'hero')],
    hero: [folder('v2', '2.0.0'), folder('v1', '1.0.0')],
  }
  vi.spyOn(skillCoreAPI, 'space').mockResolvedValue({
    id: 'space',
    tenant_id: 'tenant',
    name: 'Content',
    folder_id: 'root',
    top_k: 8,
    status: 'active',
  })
  vi.spyOn(skillCoreAPI, 'files').mockImplementation(async (parent) => {
    const found = files[parent] ?? []
    return {
      files: found,
      total: found.length,
      parent_folder: folder(parent, parent),
    }
  })
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/skills/space/core/hero?version=v1']}>
          <Routes>
            <Route
              path="/skills/:spaceId/core/:skillId"
              element={<CoreDetailPage />}
            />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  )
  await vi.waitFor(() =>
    expect(container.querySelector('h1')?.textContent).toBe('hero'),
  )
})
afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const find = (selector: string, name: string) =>
  [...document.querySelectorAll<HTMLElement>(selector)].find(
    (item) =>
      item.getAttribute('aria-label') === name || item.textContent === name,
  )!
async function choose(name: string) {
  await act(async () => find('button', 'More actions').click())
  await act(async () => find('[role="menuitem"]', name).click())
}
const question = () => document.querySelector<HTMLElement>('[role=alertdialog]')
const confirm = () => act(async () => find('button', 'Delete').click())
const settle = () =>
  act(async () => new Promise((resolve) => setTimeout(resolve, 20)))
async function reread() {
  await act(async () =>
    client.invalidateQueries({ queryKey: skillCoreKeys.all }),
  )
  await settle()
}

it.each([
  ['another version is the default one now', [folder('v2', '2.0.0')]],
  ['no version is left', []],
])(
  'deletes only the version it asked about, also when %s',
  async (_, remaining) => {
    const remove = vi
      .spyOn(skillCoreAPI, 'removeFiles')
      .mockResolvedValue({ success_count: 0, errors: ['Not found'] })
    await choose('Delete version')
    expect(question()!.textContent).toContain('Delete version 1.0.0 of “hero”?')

    files.hero = remaining
    await reread()
    expect(container.textContent).not.toContain('1.0.0')
    expect(question()!.textContent).toContain('Delete version 1.0.0 of “hero”?')
    await confirm()
    await settle()
    expect(remove.mock.calls).toEqual([[['v1']]])
    // Nor does trying again after the failure delete anything else.
    await confirm()
    expect(remove.mock.calls).toEqual([[['v1']], [['v1']]])
  },
)

it('names the default version in the picker while an older one is open', async () => {
  await act(async () => find('button', 'Version 1.0.0').click())
  const versions = [...document.querySelectorAll('[role="menuitemradio"]')].map(
    (item) => [item.textContent, item.getAttribute('aria-checked')],
  )
  expect(versions).toEqual([
    ['2.0.0 · Default', 'false'],
    ['1.0.0', 'true'],
  ])
})

it('says that uninstalling takes every version', async () => {
  const remove = vi
    .spyOn(skillCoreAPI, 'removeFiles')
    .mockImplementation(() => new Promise(() => {}))
  await choose('Uninstall skill')
  expect(question()!.textContent).toContain('Uninstall all versions of “hero”?')
  await confirm()
  expect(remove.mock.calls).toEqual([[['hero']]])
})
