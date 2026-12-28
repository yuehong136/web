import * as React from 'react'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { dialogKeys } from '@/hooks/use-dialog-apps'
import { StudioPage } from '../StudioPage'
import { useStudioStore } from '@/stores/studio'
import { useCollectionViewStore } from '@/stores/collection-view'
import { changeLanguage } from '@/locales/i18n'
import { DEFAULT_APPEARANCE, setAppearance } from '@/themes/appearance'
import type { DialogApp } from '@/types/api'
import { stubNativeDialog } from '@/components/ui/__tests__/native-dialog'
const api = vi.hoisted(() => ({
  list: vi.fn(),
  deleteSelected: vi.fn(),
  exportTemplates: vi.fn(),
  createChat: vi.fn(),
  updateChat: vi.fn(),
  importTemplates: vi.fn(),
}))
const toast = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
}))
const agents = vi.hoisted(() => ({
  templates: [] as unknown[],
  setAgent: vi.fn(),
}))
vi.mock('@/hooks/use-team-request', () => ({
  useFetchJoinedTeams: () => ({
    joinedTeams: [
      { tenant_id: 'blue', nickname: 'Blue team', role: 'normal' },
      { tenant_id: 'red', nickname: 'Red team', role: 'normal' },
      { tenant_id: 'pending', nickname: 'Invitation', role: 'invite' },
    ],
  }),
}))
vi.mock('@/api/dialog', () => ({ dialogAPI: api }))
vi.mock('@/hooks/use-agent-request', () => ({
  useFetchAgentTemplates: () => ({
    data: agents.templates,
    isLoading: false,
    isError: false,
  }),
  useSetAgent: () => ({ setAgent: agents.setAgent, isLoading: false }),
}))
vi.mock('@/lib/toast', () => ({ toast }))
const apps = [
  {
    id: 'one',
    name: 'Alpha',
    tenant_id: 'blue',
    nickname: 'Ocean group',
    tenant_avatar: '/team.png',
    description: 'First app',
    status: '1',
    icon: '',
    kb_ids: ['kb'],
    update_time: 1000,
    update_date: '1970-01-01T00:00:01Z',
  },
  {
    id: 'two',
    name: 'Beta',
    description: 'Second app',
    status: '0',
    icon: '',
    kb_ids: [],
    update_time: 2000,
    update_date: '1970-01-01T00:00:02Z',
  },
] as DialogApp[]
let root: Root
let container: HTMLDivElement
let client: QueryClient
let nativeDialog: ReturnType<typeof stubNativeDialog>
const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20))
  })
const click = (element: HTMLElement) => act(async () => element.click())
const button = (text: string, scope: ParentNode = document) =>
  [...scope.querySelectorAll<HTMLButtonElement>('button')].find(
    (element) => element.textContent === text,
  )!
const projectTypeRadios = () => [
  ...document.querySelectorAll<HTMLElement>('dialog [role="radio"]'),
]
const labelled = (label: string) =>
  container.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!
/** Open a menu through its keyboard interaction. */
const openMenu = (trigger: HTMLElement) =>
  act(async () => {
    trigger.focus()
    trigger.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }),
    )
  })
const menuItem = (text: string) =>
  [
    ...document.querySelectorAll<HTMLElement>(
      '[role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"]',
    ),
  ].find((element) => element.textContent?.trim() === text)!
const closeMenu = () =>
  act(async () =>
    document.activeElement!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    ),
  )
async function render() {
  const router = createMemoryRouter(
    [
      { path: '/studio', element: <StudioPage /> },
      { path: '/studio/create-app', element: <h1>App editor</h1> },
      { path: '/agents', element: <h1>Agents</h1> },
      { path: '/agent-templates', element: <h1>Templates</h1> },
    ],
    { initialEntries: ['/studio'] },
  )
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    ),
  )
  await settle()
  return router
}
function type(input: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const prototype =
    input instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype
  return act(async () => {
    Object.getOwnPropertyDescriptor(prototype, 'value')!.set!.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}
beforeEach(async () => {
  nativeDialog = stubNativeDialog()
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  vi.stubGlobal('matchMedia', () =>
    Object.assign(new EventTarget(), { matches: false }),
  )
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    callback(0)
    return 1
  })
  vi.clearAllMocks()
  api.list.mockResolvedValue({ dialogs: apps, total: 20 })
  api.deleteSelected.mockImplementation(async (ids: string[]) => ({
    deleted: ids,
    failed: [],
  }))
  api.createChat.mockResolvedValue({ ...apps[0], id: 'created' })
  client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  useStudioStore.getState().reset()
  useCollectionViewStore.getState().reset()
  agents.templates = []
  setAppearance({ ...DEFAULT_APPEARANCE, mode: 'light' })
  await changeLanguage('en-US')
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})
afterEach(async () => {
  await act(async () => root.unmount())
  client.clear()
  container.remove()
  vi.unstubAllGlobals()
  nativeDialog.restore()
})

it('uses a real error state and retries without exposing backend content or pretending the list is empty', async () => {
  api.list.mockRejectedValueOnce(new Error('private-response-content'))
  await render()
  expect(container.textContent).toContain('Could not load apps')
  expect(container.textContent).not.toContain('Build your first app')
  expect(container.textContent).not.toContain('private-response-content')
  await click(button('Retry'))
  await settle()
  expect(container.textContent).toContain('Alpha')
  expect(container.textContent).toContain('Apps: 20')
  expect(container.textContent).not.toContain('Recently updated')
})
it('keeps owner identity separate from the chat icon in both layouts', async () => {
  await render()
  const owner = () => container.querySelector('[title="Ocean group"]')
  expect(owner()?.textContent).toContain('Ocean group')
  expect(
    container.querySelector('[data-slot="resource-caption"]')?.textContent,
  ).toContain('Ocean group')
  await click(labelled('Grid view'))
  expect(
    owner()?.closest('[data-slot="resource-card"]')?.textContent,
  ).toContain('Ocean group')
  expect(owner()).not.toBeNull()
})

it('keeps selected IDs through status filters, view, appearance, and locale changes', async () => {
  await render()
  await click(
    container.querySelector<HTMLElement>(
      '[role="checkbox"][aria-label="Select Alpha"]',
    )!,
  )
  expect(container.textContent).toContain('1 selected')
  await openMenu(container.querySelector('[data-filter-key="status"]')!)
  await click(menuItem('Draft'))
  expect(useStudioStore.getState().filter.status).toEqual(['0'])
  expect(menuItem('Draft').getAttribute('aria-checked')).toBe('true')
  // A card filtered out of a small list fades out (~160ms) before it leaves.
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 250))
  })
  expect(container.textContent).not.toContain('Alpha')
  expect(useStudioStore.getState().selectedIds).toEqual(['one'])
  await closeMenu()
  expect(
    container.querySelector('[data-filter-key="status"]')?.textContent,
  ).toBe('StatusDraft')
  await click(labelled('Grid view'))
  expect(useCollectionViewStore.getState().chosen.studio).toBe('grid')
  await click(labelled('List view'))
  await act(async () => setAppearance({ preset: 'celadon', textScale: 1.25 }))
  await act(async () => changeLanguage('zh-CN'))
  expect(useCollectionViewStore.getState().chosen.studio).toBe('list')
  expect(useStudioStore.getState().selectedIds).toEqual(['one'])
  await act(async () => useStudioStore.getState().setFilter({ status: [] }))
  expect(
    container
      .querySelector('[role="checkbox"][aria-label="选择 Alpha"]')
      ?.getAttribute('aria-checked'),
  ).toBe('true')
})
it('selects only visible page IDs while preserving selection from another page', async () => {
  useStudioStore.setState({ selectedIds: ['off-page'] })
  await render()
  const selectPage = () =>
    container.querySelector<HTMLElement>(
      '[role="checkbox"][aria-label="Select apps on this page"]',
    )!
  await click(selectPage())
  expect(new Set(useStudioStore.getState().selectedIds)).toEqual(
    new Set(['off-page', 'one', 'two']),
  )
  await click(selectPage())
  expect(useStudioStore.getState().selectedIds).toEqual(['off-page'])
})
it('keeps the destructive confirmation and selection on failure, then clears only deleted IDs after success', async () => {
  useStudioStore.setState({ selectedIds: ['one'] })
  api.deleteSelected.mockRejectedValueOnce(new Error('sensitive-delete-detail'))
  await render()
  const toolbar = container.querySelector<HTMLElement>(
    '[role="toolbar"][aria-label="Bulk actions"]',
  )!
  expect(toolbar.textContent).toContain('1 selected')
  await click(button('Delete', toolbar))
  await click(button('Delete', document.querySelector('[role="alertdialog"]')!))
  await settle()
  expect(document.querySelector('[role="alertdialog"]')).not.toBeNull()
  expect(useStudioStore.getState().selectedIds).toEqual(['one'])
  expect(toast.error).toHaveBeenCalledExactlyOnceWith(
    'Could not delete the apps. Try again.',
  )
  expect(toast.success).not.toHaveBeenCalled()
  await click(button('Delete', document.querySelector('[role="alertdialog"]')!))
  await settle()
  expect(api.deleteSelected.mock.calls[1][0]).toEqual(['one'])
  expect(document.querySelector('[role="alertdialog"]')).toBeNull()
  expect(useStudioStore.getState().selectedIds).toEqual([])
})
it('uses keyboard-selectable project types and navigates through the router', async () => {
  const router = await render()
  await click(button('New project'))
  // The list's view switch is a radio group too; pick the dialog's choices.
  const radios = projectTypeRadios()
  await act(async () => {
    radios[0].focus()
    radios[0].dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }),
    )
  })
  await settle()
  expect(radios[1].getAttribute('aria-checked')).toBe('true')
  await click(button('Continue'))
  expect(router.state.location.pathname).toBe('/agents')
  expect(router.state.location.search).toBe('?create=1')
})
it('returns focus to the persistent project opener after continuing to Create app and pressing Escape', async () => {
  const frames: FrameRequestCallback[] = []
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    frames.push(callback)
    return frames.length
  })
  const flushFrames = () =>
    act(async () => {
      for (const callback of frames.splice(0)) callback(0)
    })
  await render()
  const origin = button('New project', container)
  origin.focus()
  await click(origin)
  await click(projectTypeRadios()[0])
  const continueButton = button('Continue')
  continueButton.focus()
  await click(continueButton)
  expect(continueButton.isConnected).toBe(false)
  expect(useStudioStore.getState().createAppModalOpen).toBe(true)
  await flushFrames()
  // Enter the second step as a user would, after the first dialog's cleanup.
  document.querySelector<HTMLInputElement>('input[id$="-name"]')!.focus()
  await act(async () =>
    document.activeElement!.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Escape',
        bubbles: true,
        cancelable: true,
      }),
    ),
  )
  expect(document.querySelector('dialog')).toBeNull()
  await flushFrames()
  expect(button('New project', container)).toBe(origin)
  expect(document.activeElement).toBe(origin)
  expect(api.createChat).not.toHaveBeenCalled()
})
it('keeps the create-app draft on failure and through theme and locale changes', async () => {
  api.createChat.mockRejectedValueOnce(new Error('private-create-error'))
  await render()
  await act(async () => useStudioStore.getState().openCreateAppModal())
  const name = document.querySelector<HTMLInputElement>('input[id$="-name"]')!
  const description = document.querySelector<HTMLTextAreaElement>('textarea')!
  await type(name, 'Draft app')
  await type(description, 'Useful draft description')
  await click(button('Create app'))
  await settle()
  expect(useStudioStore.getState().createAppModalOpen).toBe(true)
  expect(name.value).toBe('Draft app')
  expect(description.value).toBe('Useful draft description')
  expect(toast.error).toHaveBeenCalledExactlyOnceWith(
    'Could not save the app. Try again.',
  )
  await act(async () => setAppearance({ preset: 'clay', mode: 'dark' }))
  await act(async () => changeLanguage('zh-CN'))
  expect(document.querySelector('input[id$="-name"]')).toBe(name)
  expect(name.value).toBe('Draft app')
  expect(document.body.textContent).not.toContain('private-create-error')
})

it('sorts current-page results and changes their time format through the shared controls', async () => {
  await render()
  const titles = () =>
    [...container.querySelectorAll('button[data-slot="resource-name"]')].map(
      (element) => element.textContent,
    )
  const sortMenu = () =>
    container.querySelector<HTMLElement>('[data-slot="filter-bar-sort"]')!
  expect(titles()).toEqual(['Beta', 'Alpha'])
  expect(sortMenu().getAttribute('aria-label')).toBe('Sort: Newest first')
  await openMenu(sortMenu())
  await click(menuItem('Oldest first'))
  expect(titles()).toEqual(['Alpha', 'Beta'])
  await openMenu(sortMenu())
  expect(menuItem('Relative time').getAttribute('aria-checked')).toBe('true')
  await click(menuItem('Detailed time'))
  expect(useStudioStore.getState().timeFormat).toBe('detailed')
})
it('opens an app from its name and keeps per-row actions in the menu', async () => {
  const router = await render()
  await openMenu(labelled('Actions for Alpha'))
  expect(menuItem('Export template')).toBeTruthy()
  await click(menuItem('Export template'))
  expect(api.exportTemplates).toHaveBeenCalledWith(['one'])
  await click(button('Beta', container))
  expect(router.state.location.pathname).toBe('/studio/create-app')
  expect(new URLSearchParams(router.state.location.search).get('id')).toBe(
    'two',
  )
})
it('uses real server page state and disables navigation after the last page', async () => {
  await render()
  expect(container.textContent).toContain('1–12 / 20')
  await click(labelled('Previous'))
  expect(labelled('Previous').disabled).toBe(true)
  await click(labelled('Next'))
  await settle()
  expect(api.list).toHaveBeenLastCalledWith(
    expect.objectContaining({ page: 2, page_size: 12 }),
  )
  expect(labelled('Next').disabled).toBe(true)
  expect(container.textContent).toContain('13–20 / 20')
})
it('changes the server page size from the pager menu and returns to page one', async () => {
  await render()
  await openMenu(button('12 / page', container))
  await click(menuItem('24 / page'))
  await settle()
  expect(api.list).toHaveBeenLastCalledWith(
    expect.objectContaining({ page: 1, page_size: 24 }),
  )
})

const template = (id: string, title: string, canvasType: string | null) => ({
  id,
  title,
  description: `${title} description`,
  canvas_type: canvasType,
  create_time: 1,
  update_time: 1,
  user_id: 'system',
  permission: 'team',
  dsl: {
    components: {},
    graph: { nodes: [], edges: [] },
    history: [],
    messages: [],
    reference: [],
    globals: {},
    retrieval: [],
  },
})
it('opens a small studio as chat-app cards with identity chips, a create card and template suggestions', async () => {
  api.list.mockResolvedValue({
    dialogs: [{ ...apps[0], llm_id: 'deepseek-chat@DeepSeek' }, apps[1]],
    total: 2,
  })
  agents.templates = [
    template('t-agent', 'Stock research', 'Agent'),
    template('t-support', 'Help desk', 'customer_support'),
    template('t-featured', 'Knowledge assistant', 'Recommended'),
    template('t-other', 'Fourth', null),
  ]
  await render()
  const cards = [
    ...container.querySelectorAll<HTMLElement>('[data-slot="resource-card"]'),
  ]
  expect(cards).toHaveLength(2)
  const alpha = cards.find((card) => card.textContent?.includes('Alpha'))!
  const beta = cards.find((card) => card.textContent?.includes('Beta'))!
  expect(alpha.textContent).toContain('Chat app')
  expect(alpha.querySelector('[data-slot="status-dot"]')?.textContent).toBe(
    'Published',
  )
  expect(beta.querySelector('[data-slot="status-dot"]')?.textContent).toBe(
    'Draft',
  )
  expect(
    [...alpha.querySelectorAll('[data-slot="resource-chip"]')].map(
      (chip) => chip.textContent,
    ),
  ).toEqual(['deepseek-chat', '1 knowledge base'])
  expect(alpha.querySelector('[data-slot="provider-logo"]')).not.toBeNull()
  expect(beta.textContent).toContain('No knowledge base')
  expect(
    alpha.querySelector('[data-slot="entity-avatar-badge-anchor"]'),
  ).not.toBeNull()

  const row = container.querySelector<HTMLElement>(
    '[data-slot="studio-template-row"]',
  )!
  const suggestions = [...row.querySelectorAll<HTMLButtonElement>('li button')]
  expect(
    suggestions.map((element) => element.getAttribute('aria-label')),
  ).toEqual([
    'Use template Knowledge assistant',
    'Use template Stock research',
    'Use template Help desk',
  ])
  expect(row.textContent).toContain('4 templates')
  expect(row.querySelector('a')?.getAttribute('href')).toBe('/agent-templates')
  await click(suggestions[0])
  // The preview is read on first use.
  await vi.waitFor(
    async () => {
      await act(async () => {})
      expect(document.querySelector('dialog #template-name')).not.toBeNull()
    },
    { timeout: 5000 },
  )
  expect(document.body.textContent).toContain('Create from template')
  expect(
    document.querySelector<HTMLInputElement>('dialog input[id$="-name"]')
      ?.value,
  ).toBe('Knowledge assistant')
  await act(async () =>
    document.activeElement!.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Escape',
        bubbles: true,
        cancelable: true,
      }),
    ),
  )

  await click(
    container.querySelector<HTMLButtonElement>(
      '[data-slot="resource-create-card"] button',
    )!,
  )
  expect(useStudioStore.getState().projectTypeModalOpen).toBe(true)
})
it('hides the template row while a filter narrows the grid', async () => {
  api.list.mockResolvedValue({ dialogs: apps, total: 2 })
  agents.templates = [template('t-agent', 'Stock research', 'Agent')]
  await render()
  expect(
    container.querySelector('[data-slot="studio-template-row"]'),
  ).not.toBeNull()
  await openMenu(container.querySelector('[data-filter-key="status"]')!)
  await click(menuItem('Draft'))
  await closeMenu()
  expect(
    container.querySelector('[data-slot="studio-template-row"]'),
  ).toBeNull()
  expect(container.querySelector('[data-slot="resource-card"]')).not.toBeNull()
})
it('gives a first-time studio three start paths instead of header actions', async () => {
  api.list.mockResolvedValue({ dialogs: [], total: 0 })
  const router = await render()
  const header = container.querySelector('[data-slot="page-title-bar"]')!
  expect(header.textContent).not.toContain('New project')
  expect(header.textContent).not.toContain('Import')
  expect(container.querySelector('input[type=search]')).toBeNull()
  const paths = [
    ...container.querySelectorAll<HTMLButtonElement>(
      '[data-slot="empty-start"] button',
    ),
  ]
  const path = (title: string) =>
    paths.find((element) => element.textContent?.startsWith(title))!
  expect(paths).toHaveLength(3)
  await click(path('Import app templates'))
  expect(document.querySelector('dialog')?.textContent).toContain(
    'Import app templates',
  )
  await act(async () =>
    document.activeElement!.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Escape',
        bubbles: true,
        cancelable: true,
      }),
    ),
  )
  await click(path('Create a chat app'))
  expect(useStudioStore.getState().createAppModalOpen).toBe(true)
  await act(async () => useStudioStore.getState().closeCreateAppModal())
  await click(path('Start from a template'))
  expect(router.state.location.pathname).toBe('/agent-templates')
})

it('retains the failed name across a refresh and only retries that ID', async () => {
  useStudioStore.setState({ selectedIds: ['one', 'two'] })
  await render()
  api.deleteSelected.mockResolvedValueOnce({
    deleted: ['one'],
    failed: ['two'],
  })
  api.list.mockResolvedValue({ dialogs: [], total: 0 })
  await click(button('Delete', container.querySelector('[role="toolbar"]')!))
  const confirmation = () => document.querySelector('[role="alertdialog"]')!
  await click(button('Delete', confirmation()))
  await settle()
  expect(confirmation().textContent).toContain('Beta')
  expect(confirmation().textContent).not.toContain('Alpha')
  expect(useStudioStore.getState().selectedIds).toEqual(['two'])
  await click(button('Delete', confirmation()))
  await settle()
  expect(api.deleteSelected.mock.calls.map(([ids]) => ids)).toEqual([
    ['one', 'two'],
    ['two'],
  ])
  expect(useStudioStore.getState().selectedIds).toEqual([])
})

it('scopes the studio query to selected teams and clears off-scope bulk actions', async () => {
  useStudioStore.setState({ selectedIds: ['off-page'] })
  await render()
  await openMenu(container.querySelector('[data-filter-key="owner"]')!)
  expect(menuItem('Invitation')).toBeUndefined()
  await click(menuItem('Blue team'))
  await settle()
  expect(useStudioStore.getState().selectedIds).toEqual([])
  expect(api.list.mock.lastCall?.[0].owner_ids).toEqual(['blue'])
  api.list.mockResolvedValueOnce({ dialogs: [], total: 0 })
  await click(menuItem('Red team'))
  await settle()
  expect(api.list.mock.lastCall?.[0]).toMatchObject({
    owner_ids: ['blue', 'red'],
    page: 1,
  })
  await closeMenu()
  await click(button('Clear search and filters'))
  await settle()
  expect(container.textContent).toContain('Alpha')
  expect(
    container.querySelector('[data-filter-key="owner"]')?.textContent,
  ).toBe('Owner')
})

it('waits for a stale empty page to refresh before showing the first-use actions', async () => {
  const key = dialogKeys.list({ keywords: '', page: 1, page_size: 12 })
  client.setQueryData(key, { dialogs: [], total: 0 }, { updatedAt: 1 })
  let release!: () => void
  api.list.mockReturnValueOnce(
    new Promise((resolve) => {
      release = () => resolve({ dialogs: apps, total: apps.length })
    }),
  )
  await render()
  expect(api.list).toHaveBeenCalledOnce()
  expect(container.querySelector('[data-slot="empty-start"]')).toBeNull()
  expect(
    container.querySelector('[data-slot="collection-skeleton"]'),
  ).not.toBeNull()
  await act(async () => release())
  await settle()
  expect(container.textContent).toContain('Alpha')
})

it('returns to the last available page when the page being read has disappeared', async () => {
  api.list
    .mockResolvedValueOnce({ dialogs: apps, total: 13 })
    .mockResolvedValueOnce({ dialogs: [], total: 12 })
    .mockResolvedValue({ dialogs: apps, total: 12 })
  await render()
  await click(labelled('Next'))
  await settle()
  expect(api.list.mock.calls.map(([query]) => query.page)).toEqual([1, 2])
  expect(container.querySelector('[data-slot="empty-start"]')).toBeNull()
  expect(container.textContent).toContain('Alpha')
  expect(labelled('Previous').disabled).toBe(true)
})
