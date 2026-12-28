import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { APIError } from '@/api/client-types'
import { searchAPI } from '@/api/search'
import { stubChatDOM } from '@/components/chat/__tests__/chat-dom'
import { installFloatingDom } from '@/components/ui/__tests__/helpers/floating-dom'
import { searchDetailQueryOptions } from '@/hooks/use-search-request'
import { setProductLanguage } from '@/locales/i18n'
import { useSearchStore } from '@/stores/search'
import type { SearchApp } from '@/types/search'
import type { SearchSettingsFieldsProps } from '../components/SearchSettingsSheet'
import { SearchDetailPage } from '../SearchDetailPage'

vi.mock('@/hooks/use-knowledge-by-id', () => ({
  useKnowledgeBasesById: () => ({ knowledgeBases: [] }),
}))
vi.mock('../components/SearchSettingsSheet', () => ({
  default: ({
    name,
    description,
    onBasicInfoChange,
  }: SearchSettingsFieldsProps) => (
    <button
      data-fields
      onClick={() => onBasicInfoChange({ description: 'Mine' })}
    >
      {name}: {description}
    </button>
  ),
}))

const app = (id: string, description: string, updated = 1) =>
  ({
    id,
    tenant_id: 'tenant-1',
    created_by: 'tenant-1',
    name: 'Research desk',
    description,
    create_time: 0,
    update_time: updated,
    search_config: { kb_ids: ['kb-1'], top_k: 8 },
  }) as unknown as SearchApp
const outage = new APIError(502, 'HTTP_502', 'Bad gateway')

let client: QueryClient
let router: ReturnType<typeof createMemoryRouter>
let root: Root
let host: HTMLDivElement
let restoreDom: () => void
beforeEach(async () => {
  stubChatDOM()
  restoreDom = installFloatingDom()
  await setProductLanguage('en-US')
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  // What an earlier visit has left behind.
  for (const id of ['one', 'two'])
    client.setQueryData(searchDetailQueryOptions(id).queryKey, app(id, 'Old'))
  router = createMemoryRouter(
    [{ path: '/search/:id', element: <SearchDetailPage /> }],
    { initialEntries: ['/search/one'] },
  )
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  useSearchStore.getState().setSettingsOpen(false)
  client.clear()
  host.remove()
  restoreDom()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})
const settle = () =>
  act(async () => new Promise((resolve) => setTimeout(resolve, 20)))
async function open() {
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    ),
  )
  await act(async () => useSearchStore.getState().setSettingsOpen(true))
  await settle()
}
const drawer = () => document.querySelector<HTMLElement>('[role="dialog"]')!
const fields = () => drawer().querySelector<HTMLElement>('[data-fields]')
const button = (name: string) =>
  [...drawer().querySelectorAll('button')].find(
    (candidate) => candidate.textContent === name,
  )!

it('edits the settings the app has now, and never an older copy of them', async () => {
  const detail = vi.spyOn(searchAPI, 'detail').mockRejectedValue(outage)
  const update = vi
    .spyOn(searchAPI, 'update')
    .mockResolvedValue(app('one', 'Mine', 3))
  await open()
  // Searching goes on with the copy, only its settings cannot be changed.
  expect(host.querySelector('textarea')).not.toBeNull()
  expect(fields()).toBeNull()
  expect(drawer().textContent).toContain('Couldn’t load the current settings')
  expect(button('Save settings').disabled).toBe(true)

  detail.mockResolvedValue(app('one', 'A colleague’s', 2))
  await act(async () => button('Retry').click())
  await settle()
  expect(fields()!.textContent).toBe('Research desk: A colleague’s')

  // A later request that fails leaves what is being changed alone.
  await act(async () => fields()!.click())
  detail.mockRejectedValue(outage)
  await act(async () =>
    client.invalidateQueries({
      queryKey: searchDetailQueryOptions('one').queryKey,
    }),
  )
  await settle()
  expect(fields()!.textContent).toBe('Research desk: Mine')
  await act(async () => button('Save settings').click())
  expect(update.mock.calls[0][0].description).toBe('Mine')
})

it('reads the settings of the next app before they can be changed', async () => {
  const detail = vi
    .spyOn(searchAPI, 'detail')
    .mockImplementation(async (id) => app(id, `New ${id}`, 2))
  await open()
  expect(fields()!.textContent).toBe('Research desk: New one')
  let answer!: (value: SearchApp) => void
  detail.mockReturnValue(new Promise((resolve) => (answer = resolve)))
  await act(async () => router.navigate('/search/two'))
  await settle()
  expect(fields()).toBeNull()
  await act(async () => answer(app('two', 'New two', 2)))
  await settle()
  expect(fields()!.textContent).toBe('Research desk: New two')
})
