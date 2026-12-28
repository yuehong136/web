import { act, Profiler } from 'react'
import { createRoot } from 'react-dom/client'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { APIError } from '@/api/client'
import { datasourceAPI } from '@/api/datasource'
import { datasourceKeys } from '@/hooks/use-datasource-request'
import { changeLanguage } from '@/locales/i18n'
import DataSourceDetailPage from '../detail'
import {
  DataSourceKey,
  DataSourceStatus,
  type IDataSource,
  type IDataSourceLog,
} from '../types'

const PATH = '/settings/datasource-detail?id=c1'
const { connector } = datasourceAPI
const detail = (values: Partial<IDataSource> = {}) =>
  ({
    id: 'c1',
    name: 'Engineering wiki',
    source: DataSourceKey.WEBDAV,
    status: DataSourceStatus.SCHEDULED,
    refresh_freq: 30,
    prune_freq: 60,
    timeout_secs: 600,
    config: {
      base_url: 'https://dav.example.test',
      remote_path: '/docs',
      credentials: { username: 'reader', password: 'dav-secret' },
    },
    ...values,
  }) as IDataSource
const log = (values: Partial<IDataSourceLog>) =>
  ({
    id: 'l1',
    kb_id: 'kb-1',
    kb_name: 'Handbook',
    task_type: 'sync',
    status: DataSourceStatus.COMPLETED,
    new_docs_indexed: 12,
    error_count: 0,
    refresh_freq: 30,
    update_date: new Date(Date.now() - 5 * 60_000).toISOString(),
    ...values,
  }) as IDataSourceLog
const failedLog = log({
  status: DataSourceStatus.FAILED,
  error_msg: 'HTTP 401 <img src=x onerror=alert(1)>',
})

let container: HTMLDivElement
let router: ReturnType<typeof createMemoryRouter>
let unmount = async () => {}

const serve = (
  source: Partial<IDataSource> = {},
  logs: IDataSourceLog[] = [log({})],
) => {
  let stored = detail(source)
  vi.spyOn(connector, 'get').mockImplementation(async () => stored)
  vi.spyOn(connector, 'logs').mockResolvedValue({ logs, total: logs.length })
  return vi
    .spyOn(connector, 'update')
    .mockImplementation(async (_id, { status }) => {
      stored = {
        ...stored,
        status:
          status === '2' ? DataSourceStatus.PAUSED : DataSourceStatus.SCHEDULED,
      }
      return stored
    })
}

/** Until everything that was asked for has arrived. */
const settled = () =>
  vi.waitFor(async () => {
    await act(async () => new Promise((resolve) => setTimeout(resolve)))
    expect(container.querySelector('[aria-busy="true"]')).toBeNull()
  })

/** `cached` is the copy another page has left behind. */
async function open(path = PATH, cached?: IDataSource, onRender = () => {}) {
  router = createMemoryRouter(
    [
      {
        path: '/settings/datasource-detail',
        element: (
          <Profiler id="detail" onRender={onRender}>
            <DataSourceDetailPage />
          </Profiler>
        ),
      },
      { path: '/settings/datasource', element: <p>List</p> },
    ],
    { initialEntries: [path] },
  )
  const root = createRoot(container)
  const client = new QueryClient({
    defaultOptions: { queries: { retryDelay: 0 } },
  })
  if (cached) client.setQueryData(datasourceKeys.detail(cached.id), cached)
  unmount = async () => {
    await act(async () => root.unmount())
    client.clear()
  }
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    ),
  )
  if (!cached) await settled()
}

const panel = () => container.querySelector('[data-slot="sync-panel"]')!
const button = (name: string, within: ParentNode = document) =>
  [...within.querySelectorAll<HTMLButtonElement>('button')].find(
    (element) => element.textContent === name,
  )
const press = async (name: string, within?: ParentNode) => {
  await act(async () => button(name, within)!.click())
  await settled()
}
const input = (name: string) =>
  container.querySelector<HTMLInputElement>(`input[name="${name}"]`)!
const type = async (element: HTMLInputElement, value: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(element, value)
    element.dispatchEvent(new Event('input', { bubbles: true }))
  })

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
  container = document.createElement('div')
  document.body.append(container)
})
afterEach(async () => {
  await unmount()
  container.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('uses tabular digits for the next scheduled sync', async () => {
  serve({}, [log({ status: DataSourceStatus.SCHEDULED, refresh_freq: 30 })])
  await open()
  const countdown = [...panel().querySelectorAll('p')].find((item) =>
    item.textContent?.includes('Next sync'),
  )
  expect(countdown?.textContent).toContain('Next sync in 25 minutes')
  expect(countdown?.classList.contains('tabular-nums')).toBe(true)
})

it('says once how the source is doing and syncs at a press', async () => {
  const update = serve()
  await open()
  expect(panel().querySelector('h2')!.textContent).toBe('Syncing automatically')
  expect(panel().textContent).toContain('Last synced 5 minutes ago')
  expect(panel().textContent).toContain('12 new or changed documents')
  expect(panel().querySelector('a')!.getAttribute('href')).toBe(
    '/knowledge/kb-1',
  )
  expect(container.textContent!.split('Syncing automatically')).toHaveLength(2)

  await press('Sync now')
  expect(update).toHaveBeenLastCalledWith('c1', { reschedule: true })
  await press('Stop')
  expect(update).toHaveBeenLastCalledWith('c1', { status: '2' })
  expect(panel().querySelector('h2')!.textContent).toBe(
    'Automatic syncing is stopped',
  )
  expect(button('Resume')).toBeDefined()
})

it('explains a failure in plain words, keeps the raw text folded and leads to the settings', async () => {
  const update = serve({ status: DataSourceStatus.FAILED }, [failedLog])
  await open()
  expect(panel().textContent).toContain(
    'The credentials are missing, invalid or expired',
  )
  expect(panel().querySelector('pre')).toBeNull()
  await press('Technical details', panel())
  expect(panel().querySelector('pre')!.textContent).toBe(failedLog.error_msg)
  expect(panel().querySelector('img')).toBeNull()

  Element.prototype.scrollIntoView = vi.fn()
  await press('Check the connection')
  expect(document.activeElement).toBe(input('config.base_url'))

  await press('Try again')
  expect(update).toHaveBeenLastCalledWith('c1', { status: '5' })
})

it('sends a source without a knowledge base there instead of syncing into nothing', async () => {
  serve({}, [])
  await open()
  expect(panel().textContent).toContain('Not linked to a knowledge base')
  expect(panel().querySelector('a')!.getAttribute('href')).toBe('/knowledge')
  expect(button('Sync now')).toBeUndefined()
  expect(button('Stop')).toBeDefined()
  expect(container.textContent).not.toContain('Sync history')
})

it('groups the settings and keeps secrets hidden', async () => {
  serve()
  await open()
  const groups = [...container.querySelectorAll('form fieldset')].map(
    (group) => [
      group.querySelector('h3')?.textContent,
      [...group.querySelectorAll('input')]
        .map(({ name }) => name)
        .filter(Boolean),
    ],
  )
  expect(groups).toEqual([
    [
      'Connection',
      [
        'config.base_url',
        'config.credentials.username',
        'config.credentials.password',
      ],
    ],
    ['What to sync', ['config.remote_path']],
    ['Schedule', ['refresh_freq', 'timeout_secs']],
  ])
  expect(input('config.credentials.password').type).toBe('password')
})

it('holds leaving and switching sources until unsaved changes are settled', async () => {
  serve()
  await open()
  await type(input('refresh_freq'), '45')
  expect(button('Sync now')!.disabled).toBe(true)
  await act(async () => router.navigate('/settings/datasource-detail?id=c2'))
  expect(router.state.location.search).toBe('?id=c1')
  await press('Keep editing')
  expect(input('refresh_freq').value).toBe('45')

  const set = vi
    .spyOn(connector, 'set')
    .mockResolvedValue(detail({ refresh_freq: 45 }))
  button('Save')!.focus()
  await press('Save')
  expect(document.activeElement!.textContent).toBe('Settings')
  expect(set.mock.calls[0][0]).toMatchObject({
    id: 'c1',
    name: 'Engineering wiki',
    refresh_freq: 45,
    reschedule: true,
    config: { credentials: { password: 'dav-secret' } },
  })
  await act(async () => router.navigate('/settings/datasource'))
  expect(container.textContent).toBe('List')
})

it('tells a source that is not yours from one that did not load', async () => {
  serve()
  const get = vi.spyOn(connector, 'get')
  get.mockRejectedValue(new APIError(200, '109', 'no authorization'))
  await open()
  expect(container.textContent).toContain('This data source can’t be found')
  expect(button('Retry')).toBeUndefined()
  await unmount()

  get.mockRejectedValue(new APIError(500, '500', 'offline'))
  await open()
  expect(container.textContent).toContain('couldn’t be loaded')
  get.mockResolvedValue(detail())
  await press('Retry')
  expect(container.querySelector('h1')!.textContent).toBe('Engineering wiki')
})

it.each(Object.values(DataSourceKey))(
  'opens %s without changes to save',
  async (source) => {
    serve({ source, config: {} })
    await open()
    expect(container.querySelectorAll('form h3').length).toBeGreaterThan(1)
    expect(button('Save')).toBeUndefined()
    expect(button('Sync now')!.disabled).toBe(false)
    await type(input('refresh_freq'), '45')
    expect(button('Save')).toBeDefined()
    // A field without a stored value must not count as an edit of its own.
    await type(input('refresh_freq'), '30')
    expect(button('Save')).toBeUndefined()
  },
)

it('edits the settings as they are now, not as another page read them before', async () => {
  serve()
  let answer!: (source: IDataSource) => void
  const get = vi
    .spyOn(connector, 'get')
    .mockReturnValue(new Promise((resolve) => (answer = resolve)))
  const commits: unknown[] = []
  await open(PATH, detail({ refresh_freq: 5 }), () => {
    if (container.querySelector('form')) {
      commits.push([
        input('config.base_url')?.value,
        input('refresh_freq')?.value,
        input('timeout_secs')?.value,
      ])
    }
  })
  // How the source is doing shows at once, the form once it has been read.
  expect(container.querySelector('h1')!.textContent).toBe('Engineering wiki')
  expect(panel()).not.toBeNull()
  expect(container.querySelector('form')).toBeNull()
  await act(async () => answer(detail({ refresh_freq: 45 })))
  await settled()
  expect(commits[0]).toEqual(['https://dav.example.test', '45', '600'])
  expect(input('refresh_freq').value).toBe('45')

  // A later request that fails does not take away what is being typed.
  await type(input('refresh_freq'), '50')
  get.mockRejectedValue(new APIError(502, 'HTTP_502', 'Bad gateway'))
  await press('Sync now')
  await act(async () => new Promise((resolve) => setTimeout(resolve, 20)))
  expect(input('refresh_freq').value).toBe('50')
})

it('leads to the place of the settings while they are being read', async () => {
  const failed = { status: DataSourceStatus.FAILED }
  serve(failed, [failedLog])
  vi.mocked(connector.get).mockReturnValue(new Promise(() => {}))
  await open(PATH, detail(failed))
  Element.prototype.scrollIntoView = vi.fn()
  await vi.waitFor(() => act(() => button('Check the connection')!.click()))
  expect(document.activeElement!.id).toBe('datasource-settings')
  expect(Element.prototype.scrollIntoView).toHaveBeenCalled()
})

it('offers no old settings to save when they cannot be read', async () => {
  serve()
  const get = vi
    .spyOn(connector, 'get')
    .mockRejectedValue(new APIError(502, 'HTTP_502', 'Bad gateway'))
  await open(PATH, detail({ refresh_freq: 5 }))
  await settled()
  expect(container.querySelector('form')).toBeNull()
  expect(container.textContent).toContain('couldn’t be loaded')
  get.mockResolvedValue(detail({ refresh_freq: 45 }))
  await press('Retry')
  expect(input('refresh_freq').value).toBe('45')
})

it('takes a look at the advanced settings for no change', async () => {
  serve({ source: DataSourceKey.REST_API, config: {} })
  await open()
  await press('Advanced')
  const added = container.querySelectorAll('form input').length
  expect(button('Save')).toBeUndefined()
  expect(button('Test connection')!.disabled).toBe(false)
  expect(button('Sync now')!.disabled).toBe(false)

  // A setting changed there counts, also once it is out of sight again.
  await type(input('config.max_pages'), '7')
  expect(button('Save')).toBeDefined()
  await press('Standard')
  expect(container.querySelectorAll('form input').length).toBeLessThan(added)
  expect(button('Save')).toBeDefined()
  await press('Discard')
  await press('Discard', document.querySelector('[role="alertdialog"]')!)
  expect(button('Save')).toBeUndefined()
  await act(async () => router.navigate('/settings/datasource'))
  expect(container.textContent).toBe('List')
})

it('takes a look at the advanced BigQuery settings for no change', async () => {
  serve({ source: DataSourceKey.BIGQUERY, config: {} })
  await open()
  const advanced = container.querySelector<HTMLElement>(
    '[role="checkbox"], [role="switch"]',
  )!
  await act(async () => advanced.click())
  expect(advanced.getAttribute('aria-checked')).toBe('true')
  expect(button('Save')).toBeUndefined()
  expect(button('Test connection')!.disabled).toBe(false)
  await act(async () => router.navigate('/settings/datasource'))
  expect(container.textContent).toBe('List')
})

it('discards a typed Box id and secret with the other changes', async () => {
  serve({ source: DataSourceKey.BOX, config: {} })
  await open()
  const typed = (name: string) =>
    container.querySelector<HTMLInputElement>(`input[aria-label="${name}"]`)!
  await type(typed('Box client ID'), 'client')
  await type(typed('Box client secret'), 'secret')
  await type(input('refresh_freq'), '45')
  await press('Discard')
  await press('Discard', document.querySelector('[role="alertdialog"]')!)
  expect(input('refresh_freq').value).toBe('30')
  expect(typed('Box client ID').value).toBe('')
  expect(typed('Box client secret').value).toBe('')
  // Nothing is left of it that would hold back the next save either.
  const set = vi.spyOn(connector, 'set').mockResolvedValue(detail())
  await type(input('refresh_freq'), '45')
  await press('Save')
  expect(set).toHaveBeenCalledOnce()
})

it('keeps the stored Google credentials unless the reader replaces them', async () => {
  const google = {
    source: DataSourceKey.GMAIL,
    credentials_configured: true,
    config: {},
  } as Partial<IDataSource>
  serve(google)
  await open()
  const set = vi.spyOn(connector, 'set').mockResolvedValue(detail(google))
  await type(input('refresh_freq'), '45')
  await press('Save')
  expect(set).toHaveBeenCalledOnce()
  expect(set.mock.calls[0][0].config).not.toHaveProperty('credentials')

  // Opening the field alone is nothing to save.
  await press('Replace credentials')
  expect(document.body.textContent).toContain('Choose JSON file')
  expect(button('Save')).toBeUndefined()
  await type(input('refresh_freq'), '50')
  await press('Discard')
  await press('Discard', document.querySelector('[role="alertdialog"]')!)
  expect(document.body.textContent).not.toContain('Choose JSON file')
})
