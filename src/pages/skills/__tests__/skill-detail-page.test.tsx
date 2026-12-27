import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { APIError } from '@/api/client'
import { skillsAPI } from '@/api/skills'
import type { SkillVersion } from '@/api/skill-types'
import { changeLanguage } from '@/locales/i18n'
import { SkillDetailPage } from '../skill-detail-page'

const id = (char: string) => char.repeat(32)
const SPACE = id('a')
const SKILL = id('b')
const times = { create_time: 1, update_time: 2 }

let root: Root
let container: HTMLDivElement
let phone = false

beforeEach(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  vi.stubGlobal('matchMedia', (query: string) =>
    Object.assign(new EventTarget(), {
      matches: phone && query === '(width < 48rem)',
    }),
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
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})
afterEach(async () => {
  phone = false
  await act(async () => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const version = (
  char: string,
  name: string,
  patch: Partial<SkillVersion> = {},
): SkillVersion => ({
  ...times,
  id: id(char),
  skill_id: SKILL,
  version: name,
  content_digest: 'e'.repeat(64),
  state: 'installed',
  index_state: 'ready',
  file_count: 2,
  total_size: 48_200,
  ...patch,
})

async function open(
  versions: SkillVersion[],
  active: string | null,
  {
    writable = true,
    owner = 'python' as 'python' | 'go',
    query = '',
    failure = undefined as Error | undefined,
  } = {},
) {
  const base = { ...times, state: 'active' as const, revision: 3 }
  vi.spyOn(skillsAPI, 'space').mockResolvedValue({
    ...base,
    id: SPACE,
    name: 'Content',
    description: '',
    backend_owner: owner,
    root_folder_id: SPACE,
    active_generation_id: null,
  })
  vi.spyOn(skillsAPI, 'skill').mockResolvedValue({
    skill: {
      ...base,
      id: SKILL,
      space_id: SPACE,
      name: 'hero',
      description: 'Draws a hero',
      tags: ['art'],
      active_version_id: active,
    },
    versions,
  })
  vi.spyOn(skillsAPI, 'capabilities').mockResolvedValue({
    backend: 'python',
    writable,
    schema_version: 1,
    sources: ['local'],
    search_modes: ['keyword'],
    search_available: true,
    storage_available: true,
  })
  const files = vi.spyOn(skillsAPI, 'files').mockResolvedValue({
    files: ['SKILL.md', 'references/notes.md'].map((path) => ({
      path,
      size: 10,
      sha256: 'f'.repeat(64),
      media_type: 'text/markdown',
    })),
  })
  if (failure) files.mockRejectedValueOnce(failure)
  vi.spyOn(skillsAPI, 'file').mockResolvedValue(
    new Blob(['# Hero\n\nHow to draw one.']),
  )
  const activate = vi
    .spyOn(skillsAPI, 'activate')
    .mockImplementation(() => new Promise(() => {}))
  await act(async () =>
    root.render(
      <QueryClientProvider
        client={
          new QueryClient({ defaultOptions: { queries: { retry: false } } })
        }
      >
        <MemoryRouter
          initialEntries={[`/skills/${SPACE}/skills/${SKILL}${query}`]}
        >
          <Routes>
            <Route
              path="/skills/:spaceId/skills/:skillId"
              element={<SkillDetailPage />}
            />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  )
  await vi.waitFor(() =>
    expect(container.querySelector('h1')?.textContent).toBe('hero'),
  )
  return { files, activate }
}

const button = (name: string) =>
  [...document.querySelectorAll('button')].find(
    (item) =>
      item.getAttribute('aria-label') === name || item.textContent === name,
  )
const notice = () => container.querySelector('.skill-notice')?.textContent
async function menu() {
  await act(async () => button('More actions')!.click())
  return [...document.querySelectorAll<HTMLElement>('[role^="menuitem"]')].map(
    (item) => item.textContent,
  )
}

it('is a page to read: one h1, the files, the document and nothing else to do', async () => {
  await open([version('c', '1.0.0')], id('c'))
  await vi.waitFor(() =>
    expect(container.querySelector('article h2')?.textContent).toBe('Hero'),
  )
  expect(
    [...document.querySelectorAll('h1')].map((node) => node.textContent),
  ).toEqual(['hero'])
  expect(container.querySelector('nav[aria-label="Files"]')).not.toBeNull()
  expect(notice()).toBeUndefined()
  expect(button('Set active')).toBeUndefined()
  expect(await menu()).toEqual([
    'Download ZIP',
    'Clear active version',
    'Delete versionClear the active version or switch to another one first',
    'Uninstall skill',
  ])
})

it('says that no version is active and activates the shown one', async () => {
  const { activate } = await open([version('c', '1.0.0')], null)
  expect(notice()).toContain('No version is active')
  await act(async () => button('Set active')!.click())
  expect(activate).toHaveBeenCalledWith(
    SPACE,
    SKILL,
    id('c'),
    3,
    expect.any(String),
  )
})

it('does not ask for files of a version that was never installed', async () => {
  const { files } = await open(
    [version('c', '1.0.0', { state: 'install_failed' })],
    null,
  )
  expect(container.querySelector('[role=alert]')?.textContent).toContain(
    'was not installed',
  )
  expect(files).not.toHaveBeenCalled()
  expect(button('Delete version')?.disabled).toBe(false)
})

it('gives the reason next to what a read-only service does not allow', async () => {
  await open([version('c', '1.0.0')], id('c'), { writable: false })
  expect(notice()).toBeUndefined()
  const reason = 'This service does not allow changes'
  expect(await menu()).toEqual([
    'Download ZIP',
    `Clear active version${reason}`,
    `Delete version${reason}`,
    `Uninstall skill${reason}`,
  ])
})

it('names the service that may change a skill it does not own', async () => {
  await open([version('c', '1.0.0')], id('c'), { owner: 'go' })
  expect((await menu()).at(-1)).toBe(
    'Uninstall skillChange it on the service that owns it',
  )
})

it('offers the other versions when the linked one is gone', async () => {
  await open([version('c', '1.0.0')], id('c'), { query: `?version=${id('9')}` })
  const alert = container.querySelector('[role=alert]')!
  expect(alert.textContent).toContain('The linked version is unavailable')
  expect(await menu()).toEqual([
    'Uninstall skillThe linked version is unavailable. Choose another version.',
  ])
  await act(async () => button('Version Choose a version')!.click())
  await act(async () =>
    document.querySelector<HTMLElement>('[role="menuitemradio"]')!.click(),
  )
  await vi.waitFor(() =>
    expect(container.querySelector('article h2')?.textContent).toBe('Hero'),
  )
})

it('puts a failed request where the skill would be and opens it on retry', async () => {
  await open([version('c', '1.0.0')], id('c'), {
    failure: new APIError(503, 'STORAGE', 'internal detail'),
  })
  await vi.waitFor(() =>
    expect(container.querySelector('[role=alert]')?.textContent).toBe(
      'This skill could not be openedThe required service is unavailable. Try again later.Retry',
    ),
  )
  await act(async () => button('Retry')!.click())
  await vi.waitFor(() =>
    expect(container.querySelector('article h2')?.textContent).toBe('Hero'),
  )
  expect(container.querySelector('[role=alert]')).toBeNull()
})

it('opens the file list as a sheet on phones and closes it after a choice', async () => {
  phone = true
  await open([version('c', '1.0.0'), version('d', '0.9.0')], id('c'))
  await vi.waitFor(() => expect(button('Files SKILL.md')).toBeDefined())
  await act(async () => button('Files SKILL.md')!.click())
  const sheet = document.querySelector('[role="dialog"]')!
  await act(async () =>
    sheet.querySelector<HTMLElement>('[title="references/notes.md"]')!.click(),
  )
  await vi.waitFor(() =>
    expect(button('Files references/notes.md')).toBeDefined(),
  )
  expect(document.querySelector('[role="dialog"][data-open]')).toBeNull()
  expect(await menu()).toEqual(
    expect.arrayContaining(['1.0.0 · Active', '0.9.0', 'Details']),
  )
})
