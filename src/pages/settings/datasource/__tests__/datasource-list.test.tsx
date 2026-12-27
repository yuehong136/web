import { act, useLayoutEffect } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { APIError } from '@/api/client'
import { datasourceAPI } from '@/api/datasource'
import { changeLanguage } from '@/locales/i18n'
import DataSourcePage from '..'
import {
  DataSourceKey,
  DataSourceStatus,
  type IDataSource,
  type IDataSourceLog,
} from '../types'

const showAddingModal = vi.fn()
const listState = {
  list: [] as IDataSource[],
  isPending: false,
  error: null as unknown,
  refetch: vi.fn(),
}

vi.mock('@/hooks/use-datasource-request', async (original) => ({
  ...(await original<object>()),
  useListDataSource: () => listState,
  useDeleteDataSource: () => ({
    handleDeleteAsync: vi.fn(),
    deleteLoading: false,
  }),
  useAddDataSource: () => ({
    addSource: undefined,
    addLoading: false,
    addingModalVisible: false,
    handleAddOk: vi.fn(),
    hideAddingModal: vi.fn(),
    showAddingModal,
  }),
}))

const source = (
  id: string,
  type: DataSourceKey,
  status: DataSourceStatus,
): IDataSource =>
  ({ id, name: `Source ${id}`, source: type, status }) as IDataSource

let root: Root
let container: HTMLDivElement
let pathname = ''

function Location() {
  const location = useLocation()
  useLayoutEffect(() => {
    pathname = location.pathname
  }, [location.pathname])
  return null
}

const render = async () =>
  act(async () =>
    root.render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={['/settings/datasource']}>
          <Routes>
            <Route path="/settings/datasource" element={<DataSourcePage />} />
            <Route path="/settings/datasource-detail" element={<Location />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  )

beforeEach(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  await changeLanguage('en-US')
  showAddingModal.mockReset()
  Object.assign(listState, { list: [], isPending: false, error: null })
  listState.refetch.mockReset()
  pathname = ''
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('shows connected sources as cards with logo tiles and status dots', async () => {
  listState.list = [
    source('a', DataSourceKey.S3, DataSourceStatus.FAILED),
    source('b', DataSourceKey.GITHUB, DataSourceStatus.COMPLETED),
  ]
  await render()

  const grid = container.querySelector('[aria-label="Added Data Sources"]')!
  const cards = grid.querySelectorAll('[data-slot="resource-card"]')
  expect(cards).toHaveLength(2)
  expect(cards[0].querySelector('[data-slot="connector-logo"]')).not.toBeNull()
  expect(cards[0].textContent).toContain('Source a')
  expect(cards[0].textContent).toContain('S3')
  const failed = cards[0].querySelector('[data-slot="status-dot"]')!
  expect(failed.getAttribute('data-tone')).toBe('error')
  expect(failed.textContent).toBe('Last sync failed')
  expect(
    cards[1]
      .querySelector('[data-slot="status-dot"]')
      ?.getAttribute('data-tone'),
  ).toBe('success')
  expect(
    cards[0]
      .querySelector('a[aria-label="Settings for Source a"]')
      ?.getAttribute('href'),
  ).toBe('/settings/datasource-detail?id=a')
  expect(
    cards[0].querySelector('button[aria-label="Delete Source a"]'),
  ).not.toBeNull()
  expect(container.querySelector('[data-slot="empty-start"]')).toBeNull()

  await act(async () =>
    cards[1]
      .querySelector<HTMLButtonElement>('[data-slot="resource-name"]')!
      .click(),
  )
  expect(pathname).toBe('/settings/datasource-detail')
})

it('offers start paths on first use and opens the add dialog for them', async () => {
  await render()

  const empty = container.querySelector('[data-slot="empty-start"]')!
  expect(empty.textContent).toContain('Connect your first data source')
  const paths = empty.querySelectorAll('ul button')
  expect(paths).toHaveLength(3)
  await act(async () => (paths[0] as HTMLButtonElement).click())
  expect(showAddingModal).toHaveBeenCalledWith(
    expect.objectContaining({ id: DataSourceKey.S3, name: 'S3' }),
  )
})

it('lists every connector type once, grouped, each opening its add dialog', async () => {
  await render()

  const groups = container.querySelectorAll('[data-connector-group]')
  expect(
    [...groups].map((group) => group.getAttribute('data-connector-group')),
  ).toEqual([
    'storage',
    'collaboration',
    'codeRepository',
    'database',
    'communication',
  ])
  const tiles = container.querySelectorAll<HTMLButtonElement>(
    '[data-connector-group] button',
  )
  expect(tiles).toHaveLength(Object.values(DataSourceKey).length)
  const notion = [...tiles].find(
    (tile) => tile.getAttribute('aria-label') === 'Add Notion',
  )!
  await act(async () => notion.click())
  expect(showAddingModal).toHaveBeenCalledWith(
    expect.objectContaining({ id: DataSourceKey.NOTION }),
  )
})

it('shows a loading state instead of the first-use page while listing', async () => {
  listState.isPending = true
  await render()
  expect(container.querySelector('[data-slot="empty-start"]')).toBeNull()
  expect(container.querySelector('[aria-busy="true"]')).not.toBeNull()
  expect(container.querySelector('[data-connector-group]')).not.toBeNull()
})

it('never takes a failed request for a first visit', async () => {
  listState.error = new APIError(500, '500', 'offline')
  await render()
  expect(container.querySelector('[data-slot="empty-start"]')).toBeNull()
  const retry = [...container.querySelectorAll('button')].find(
    (element) => element.textContent === 'Retry',
  )!
  await act(async () => retry.click())
  expect(listState.refetch).toHaveBeenCalledTimes(1)

  listState.error = new APIError(403, '403', 'Forbidden')
  await render()
  expect(container.textContent).toContain('You don’t have access')
  expect(container.textContent).not.toContain('Retry')
  expect(container.querySelector('[data-connector-group]')).toBeNull()
})

it('reads the runs of a source only when somebody asks for its last sync', async () => {
  const logs = vi.spyOn(datasourceAPI.connector, 'logs').mockResolvedValue({
    total: 1,
    logs: [
      {
        id: 'l1',
        kb_id: 'kb-1',
        kb_name: 'Handbook',
        status: DataSourceStatus.FAILED,
        error_msg: 'HTTP 401 Unauthorized',
        update_date: new Date(Date.now() - 2 * 3_600_000).toISOString(),
      } as IDataSourceLog,
    ],
  })
  listState.list = [
    source('a', DataSourceKey.S3, DataSourceStatus.FAILED),
    source('b', DataSourceKey.GITHUB, DataSourceStatus.SCHEDULED),
  ]
  await render()
  expect(container.textContent).toContain('2 connections · 1 failed to sync')
  expect(logs).not.toHaveBeenCalled()

  await act(async () =>
    container
      .querySelector<HTMLButtonElement>(
        '[aria-label="See why Source a failed to sync"]',
      )!
      .click(),
  )
  await vi.waitFor(async () => {
    await act(async () => new Promise((resolve) => setTimeout(resolve)))
    const text = document.querySelector('[role="dialog"]')!.textContent
    expect(text).toContain('The credentials are missing, invalid or expired')
    expect(text).toContain('2 hours ago')
    expect(text).toContain('Handbook')
  })
  expect(logs).toHaveBeenCalledTimes(1)
  expect(logs.mock.calls[0][0]).toBe('a')
})

const search = async (value: string, isComposing = false) =>
  act(async () => {
    const field = container.querySelector<HTMLInputElement>(
      'input[type="search"]',
    )!
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(field, value)
    field.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing }))
  })
const tiles = () =>
  [
    ...container.querySelectorAll<HTMLButtonElement>(
      '[data-connector-group] button',
    ),
  ].map((tile) => tile.getAttribute('aria-label'))

it('finds a connector type by any of its names and marks the ones in use', async () => {
  listState.list = [
    source('a', DataSourceKey.S3, DataSourceStatus.SCHEDULED),
    source('b', DataSourceKey.S3, DataSourceStatus.SCHEDULED),
  ]
  await render()
  const s3 = container.querySelector('[aria-label="Add S3"]')!
  expect(s3.textContent).toContain('2 added')
  expect(container.querySelectorAll('[data-connector-group] [id]').length).toBe(
    Object.values(DataSourceKey).length + 1,
  )

  await search('GCS')
  expect(tiles()).toEqual(['Add Google Cloud Storage'])
  await search('microsoft 365')
  expect(tiles()).toEqual([
    'Add OneDrive',
    'Add Microsoft Teams',
    'Add SharePoint',
    'Add Outlook',
  ])
  await search('网盘')
  expect(tiles()).toContain('Add Dropbox')

  await search('feishu')
  expect(tiles()).toEqual([])
  expect(container.textContent).toContain('Nothing found for “feishu”')
  const clear = [...container.querySelectorAll('button')].find(
    (element) => element.textContent === 'Clear search',
  )!
  await act(async () => clear.click())
  expect(tiles()).toHaveLength(Object.values(DataSourceKey).length)
})

it('waits for the input method before it searches', async () => {
  await render()
  const field = container.querySelector<HTMLInputElement>(
    'input[type="search"]',
  )!
  await search("wang'pan", true)
  expect(field.value).toBe("wang'pan")
  expect(tiles()).toHaveLength(Object.values(DataSourceKey).length)
  await search('网盘', true)
  await act(async () =>
    field.dispatchEvent(
      new CompositionEvent('compositionend', { bubbles: true }),
    ),
  )
  expect(tiles()).toContain('Add Dropbox')
  expect(tiles()).not.toContain('Add Notion')
})
