// @vitest-environment jsdom
import { act, type PropsWithChildren } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import i18n from '@/locales/i18n'
import { APIError } from '@/api/client-types'
import { MCPPage } from '@/pages/settings/mcp/mcp-page'
import type { MCPServer } from '@/types/mcp'
import {
  WorkbenchHeaderProvider,
  useWorkbenchHeaderState,
} from '@/components/layout/workbench-header'

const mocks = vi.hoisted(() => ({
  servers: [] as MCPServer[],
  remove: vi.fn(),
  testConnection: vi.fn(),
  previewTest: vi.fn(),
  testTool: vi.fn(),
  exportServers: vi.fn(),
  importServers: vi.fn(),
  fetchTools: vi.fn(),
  refetch: vi.fn(),
  copy: vi.fn(),
  download: vi.fn(),
  dismiss: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
  isError: false,
}))
vi.mock('@/hooks/use-mcp-request', () => ({
  mcpQueryKeys: { servers: () => ['mcp', 'servers'] },
  useFetchMCPTools: mocks.fetchTools,
  useFetchMCPServers: () => ({
    data: { mcp_servers: mocks.servers },
    isPending: false,
    isFetching: false,
    isError: mocks.isError,
    refetch: mocks.refetch,
  }),
  useDeleteMCPServer: () => ({ mutateAsync: mocks.remove, isPending: false }),
  useTestMCPConnection: () => ({ mutateAsync: mocks.testConnection }),
  useMCPServerRecord: (id: string) => ({
    data: mocks.servers.find((server) => server.id === id),
  }),
  useMCPStats: () => ({
    totalServers: 2,
    activeServers: 1,
    totalTools: 1,
    serverTypes: 2,
    isLoading: false,
  }),
  getServerTools: (server: MCPServer) =>
    server.id === 'old-server' ? [{ name: 'weather' }] : [],
}))
vi.mock('@/lib/download', async (original) => ({
  ...(await original<typeof import('@/lib/download')>()),
  downloadTextFile: mocks.download,
}))
vi.mock('@/api/mcp', () => ({
  mcpAPI: {
    testConnection: mocks.previewTest,
    testTool: mocks.testTool,
    export: mocks.exportServers,
    import: mocks.importServers,
  },
}))
vi.mock('@/lib/toast', () => ({
  toast: { success: mocks.success, error: mocks.error, dismiss: mocks.dismiss },
}))
vi.mock('@/lib/utils', async (original) => ({
  ...(await original<typeof import('@/lib/utils')>()),
  copyToClipboard: mocks.copy,
}))
vi.mock('@/components/mcp/MCPServerForm', () => ({
  MCPServerForm: ({
    server,
    onCancel,
  }: {
    server?: MCPServer
    onCancel: () => void
  }) => (
    <div>
      <p>{server?.name || 'New server form'}</p>
      <button onClick={onCancel}>Cancel form</button>
    </div>
  ),
}))

vi.mock('react-resizable-panels', () => ({
  Group: ({ children }: PropsWithChildren) => <div>{children}</div>,
  Panel: ({ children }: PropsWithChildren) => <div>{children}</div>,
  Separator: ({ 'aria-label': label }: { 'aria-label': string }) => (
    <hr aria-label={label} />
  ),
}))

let root: Root
let container: HTMLDivElement
let phone = false
const server = (id: string, type: string, created: string): MCPServer =>
  ({
    id,
    name: id,
    server_type: type,
    url: `https://example.com/${id}`,
    create_time: created,
    headers: { Authorization: 'Bearer test' },
    variables: { region: 'eu', tools: { weather: {} } },
  }) as MCPServer

function LocationProbe() {
  const current = useLocation()
  return (
    <output data-testid="location">{`${current.pathname}${current.search}`}</output>
  )
}
const location = () =>
  document.querySelector('[data-testid="location"]')?.textContent

/** The app shell's header: the route title steps aside when a page claims it. */
function ShellHarness({ children }: PropsWithChildren) {
  const { value, titleClaimed, titleRef, actionsRef } =
    useWorkbenchHeaderState()
  return (
    <>
      <header>
        {titleClaimed ? null : <h1>Settings route title</h1>}
        <div ref={titleRef} />
        <div ref={actionsRef} />
      </header>
      <div data-main-task-area>
        <WorkbenchHeaderProvider value={value}>
          {children}
        </WorkbenchHeaderProvider>
      </div>
    </>
  )
}

const render = async (path = '/settings/mcp', { shell = false } = {}) => {
  const client = new QueryClient()
  const page = shell ? (
    <ShellHarness>
      <MCPPage />
    </ShellHarness>
  ) : (
    <MCPPage />
  )
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route
              path="/settings/mcp"
              element={
                <>
                  {page}
                  <LocationProbe />
                </>
              }
            />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  )
}

beforeEach(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  vi.stubGlobal('matchMedia', (query: string) =>
    Object.assign(new EventTarget(), {
      matches: (query === '(width < 48rem)') === phone,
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
  vi.clearAllMocks()
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    width: 1400,
    height: 900,
    x: 0,
    y: 0,
    top: 0,
    left: 0,
    right: 1400,
    bottom: 900,
    toJSON() {},
  })
  mocks.isError = false
  mocks.servers = [
    server('old-server', 'sse', '2026-01-01'),
    server('new-server', 'streamable-http', '2026-02-01'),
  ]
  mocks.remove.mockResolvedValue(undefined)
  mocks.copy.mockResolvedValue(undefined)
  mocks.testConnection.mockResolvedValue([{ name: 'weather' }])
  mocks.previewTest.mockResolvedValue([{ name: 'weather', description: '' }])
  mocks.testTool.mockResolvedValue({ content: [], isError: false })
  mocks.exportServers.mockResolvedValue({ mcpServers: { a: { url: 'u' } } })
  mocks.fetchTools.mockReturnValue({
    data: {
      'old-server': [{ name: 'weather', description: 'Current weather' }],
      'new-server': [{ name: 'search', description: 'Web search' }],
    },
    refetch: mocks.refetch,
    isPending: false,
    isError: false,
    isFetching: false,
  })
  await i18n.changeLanguage('en-US')
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})
afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  phone = false
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const button = (label: string) =>
  document.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!
const textButton = (text: string) =>
  Array.from(document.querySelectorAll<HTMLButtonElement>('button')).find(
    (element) => element.textContent === text,
  )!
const click = async (element: HTMLElement) => {
  await act(async () => element.click())
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
}
const openMenu = (name = 'new-server') =>
  act(async () => {
    const trigger = button(`Actions for ${name}`)
    trigger.focus()
    trigger.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }),
    )
  })
const menuItem = (text: string) =>
  Array.from(document.querySelectorAll<HTMLElement>('[role="menuitem"]')).find(
    (element) => element.textContent === text,
  )!
const rowNames = () =>
  Array.from(
    container.querySelectorAll('table[aria-label="Connectors"] tbody tr'),
  ).map(
    (row) => row.querySelector('td button:not([role="checkbox"])')?.textContent,
  )
const tab = (name: string) =>
  Array.from(document.querySelectorAll<HTMLElement>('[role="tab"]')).find(
    (element) => element.textContent === name,
  )!
const activate = (element: HTMLElement) =>
  act(async () => {
    element.dispatchEvent(
      new MouseEvent('mousedown', { bubbles: true, button: 0 }),
    )
    element.focus()
  })

it('lists servers in one table under its own page heading', async () => {
  await render()
  expect(container.querySelectorAll('h1')).toHaveLength(1)
  expect(rowNames()).toEqual(['new-server', 'old-server'])
  expect(textButton('Create server')).toBeTruthy()
  expect(container.querySelector('a[href="/home"]')).toBeTruthy()
  expect(container.textContent).toContain('Ready servers')
  await click(button('Copy URL for new-server'))
  expect(mocks.copy).toHaveBeenCalledWith('https://example.com/new-server')
  await click(button('Test connection to new-server'))
  // By its id: the list has no request headers to test it with.
  expect(mocks.testConnection).toHaveBeenCalledWith('new-server')
  expect(mocks.refetch).toHaveBeenCalledOnce()
})

it('lists servers as rows on a phone, each with its tools, address and menu', async () => {
  phone = true
  await render()
  expect(container.querySelector('table')).toBeNull()
  const [row] = container.querySelectorAll('ul[aria-label="Connectors"] li')
  expect(row.textContent).toContain('https://example.com/new-server')
  expect(button('Actions for new-server')).toBeTruthy()
  await click(textButton('new-server'))
  expect(location()).toContain('new-server')
  // One action stays in the head, the others fold into its menu.
  expect(textButton('Create server')).toBeTruthy()
  expect(button('More actions')).toBeTruthy()
})

it('confirms deletion, never deletes on cancel, restores focus and retries failures', async () => {
  const nativeConfirm = vi.spyOn(window, 'confirm')
  mocks.remove.mockRejectedValueOnce(new Error('failed'))
  await render()
  await openMenu()
  await click(menuItem('Delete server'))
  expect(document.querySelector('[role="alertdialog"]')?.textContent).toContain(
    'new-server',
  )
  await click(textButton('Cancel'))
  expect(document.querySelector('[role="alertdialog"]')).toBeNull()
  expect(document.activeElement).toBe(button('Actions for new-server'))
  expect(mocks.remove).not.toHaveBeenCalled()
  await openMenu()
  await click(menuItem('Delete server'))
  await click(textButton('Confirm delete'))
  expect(document.querySelector('[role="alertdialog"]')).toBeTruthy()
  await click(textButton('Confirm delete'))
  expect(mocks.remove).toHaveBeenLastCalledWith(['new-server'])
  expect(document.querySelector('[role="alertdialog"]')).toBeNull()
  expect(nativeConfirm).not.toHaveBeenCalled()
})

it('opens create and edit forms and restores the initiating control', async () => {
  await render()
  const create = textButton('Create server')
  await click(create)
  expect(document.querySelector('[role="dialog"]')?.textContent).toContain(
    'New server form',
  )
  await click(textButton('Cancel form'))
  expect(document.activeElement).toBe(create)
  await openMenu()
  await click(menuItem('Edit config'))
  expect(document.querySelector('[role="dialog"]')?.textContent).toContain(
    'new-server',
  )
  await click(textButton('Cancel form'))
  expect(document.activeElement).toBe(button('Actions for new-server'))
})

it('distinguishes a failed query from an empty list', async () => {
  mocks.isError = true
  await render()
  expect(container.textContent).toContain('Unable to load servers')
  expect(container.textContent).not.toContain('No MCP servers yet')
  await click(textButton('Retry'))
  expect(mocks.refetch).toHaveBeenCalledOnce()
})

it('opens a server in the side panel with Tools, Batch and Test tabs', async () => {
  await render()
  await click(textButton('new-server'))
  expect(location()).toBe('/settings/mcp?tab=tools&server=new-server')
  expect(
    Array.from(document.querySelectorAll('[role="tab"]')).map(
      (element) => element.textContent,
    ),
  ).toEqual(['Tools', 'Batch', 'Test'])
  expect(mocks.fetchTools).toHaveBeenLastCalledWith(['new-server'], true, 30)
  await click(button('Run search'))
  await click(textButton('Review call'))
  expect(mocks.testTool).not.toHaveBeenCalled()
  await click(textButton('Allow once'))
  expect(mocks.testTool).toHaveBeenCalledExactlyOnceWith({
    mcp_id: 'new-server',
    tool_name: 'search',
    arguments: {},
    timeout: 30,
  })
})

it('prefills the connection test from the server and sends seconds', async () => {
  await render('/settings/mcp?tab=test&server=old-server')
  const url = document.querySelector<HTMLInputElement>('#mcp-test-url')!
  expect(url.value).toBe('https://example.com/old-server')
  expect(
    document.querySelector<HTMLInputElement>('#mcp-test-timeout')!.value,
  ).toBe('10')
  await click(textButton('Test connection'))
  expect(mocks.previewTest).toHaveBeenCalledExactlyOnceWith({
    url: 'https://example.com/old-server',
    server_type: 'sse',
    timeout: 10,
    headers: { Authorization: 'Bearer test' },
    variables: { region: 'eu' },
  })
  expect(document.body.textContent).toContain('Connected, 1 tool found')
})

it('explains a blocked connection without rendering the upstream message', async () => {
  await render('/settings/mcp?tab=test&server=old-server')
  mocks.previewTest.mockRejectedValueOnce(
    new APIError(200, 'MCP_FAKE_IP', 'private-credential'),
  )
  await click(textButton('Test connection'))
  expect(document.body.textContent).toContain(i18n.t('mcp.errors.fakeIp'))
  expect(document.body.textContent).not.toContain('private-credential')
  await click(textButton('Test connection'))
  expect(document.body.textContent).toContain('Connected, 1 tool found')
})

it('reports only failed imports for retry without exposing remote details', async () => {
  await render('/settings/mcp?tab=batch')
  const textarea =
    document.querySelector<HTMLTextAreaElement>('#mcp-batch-import')!
  const sample = { type: 'sse', url: 'https://example.com/mcp' }
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      'value',
    )!.set!.call(textarea, JSON.stringify({ good: sample, bad: sample }))
    textarea.dispatchEvent(new Event('input', { bubbles: true }))
  })
  mocks.importServers.mockResolvedValueOnce({
    results: [
      { server: 'good_1', success: true },
      {
        server: 'bad',
        success: false,
        error_code: 'MCP_DNS_FAILED',
        message: 'private-credential',
      },
    ],
  })
  await click(textButton('Import servers'))
  expect(JSON.parse(textarea.value)).toEqual({ bad: sample })
  expect(document.body.textContent).toContain(i18n.t('mcp.errors.dns'))
  expect(document.body.textContent).not.toContain('private-credential')
  expect(document.body.textContent).toContain(
    i18n.t('mcp.batch.operations.import.success', { count: 1 }),
  )
  expect(document.body.textContent).toContain(
    i18n.t('mcp.batch.operations.import.failed', { count: 1 }),
  )
})

it('exports and deletes the selected servers from the Batch tab', async () => {
  await render('/settings/mcp?tab=batch')
  await click(
    container.querySelector<HTMLElement>('[aria-label="Select old-server"]')!,
  )
  expect(document.body.textContent).toContain('1 server selected')
  await click(textButton('Export'))
  expect(mocks.exportServers).toHaveBeenCalledExactlyOnceWith({
    mcp_ids: ['old-server'],
  })
  expect(
    document.querySelector<HTMLTextAreaElement>(
      'textarea[aria-label="Exported configuration"]',
    )!.value,
  ).toContain('"a"')
  await click(textButton('Delete'))
  expect(document.querySelector('[role="alertdialog"]')?.textContent).toContain(
    'Delete 1 server?',
  )
  await click(
    document.querySelector<HTMLElement>(
      '[role="alertdialog"] button:last-of-type',
    )!,
  )
  expect(mocks.remove).toHaveBeenCalledExactlyOnceWith(['old-server'])
})

it('submits an import once while pending and preserves a rejected draft for retry', async () => {
  await render('/settings/mcp?tab=batch')
  const servers = { sample: { url: 'https://example.com/mcp' } }
  const draft = JSON.stringify(servers)
  const textarea =
    document.querySelector<HTMLTextAreaElement>('#mcp-batch-import')!
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      'value',
    )!.set!.call(textarea, draft)
    textarea.dispatchEvent(new Event('input', { bubbles: true }))
  })
  const submit = textButton('Import servers')
  const pending = Promise.withResolvers<void>()
  mocks.importServers.mockReturnValueOnce(pending.promise)

  await act(async () => {
    submit.click()
    submit.click()
  })
  expect(mocks.importServers).toHaveBeenCalledExactlyOnceWith({
    mcpServers: servers,
  })
  expect(submit.disabled).toBe(true)
  expect(submit.getAttribute('aria-busy')).toBe('true')

  await act(async () => pending.reject(new Error('request failed')))
  expect(mocks.error).toHaveBeenCalledWith('Could not import the configuration')
  expect(textarea.value).toBe(draft)
  expect(submit.disabled).toBe(false)

  mocks.importServers.mockResolvedValueOnce({
    results: [{ server: 'sample', success: true }],
  })
  await click(submit)
  expect(mocks.importServers).toHaveBeenCalledTimes(2)
  expect(mocks.importServers).toHaveBeenLastCalledWith({ mcpServers: servers })
  expect(textarea.value).toBe('')
  expect(submit.disabled).toBe(true)
})

it('switches tabs through the URL so the panel can be linked', async () => {
  await render('/settings/mcp?tab=tools')
  expect(mocks.fetchTools).toHaveBeenLastCalledWith(
    ['old-server', 'new-server'],
    true,
    30,
  )
  await activate(tab('Test'))
  expect(location()).toBe('/settings/mcp?tab=test')
  await click(button('Close details'))
  expect(location()).toBe('/settings/mcp')
})

it.each([
  '/settings/mcp',
  '/settings/mcp?tab=tools',
  '/settings/mcp?tab=test',
  '/settings/mcp?tab=batch',
])('has exactly one h1 inside the app shell at %s', async (path) => {
  await render(path, { shell: true })
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
  expect(
    [...document.querySelectorAll('h1')].map((heading) => heading.textContent),
  ).toEqual([i18n.t('mcp.servers.title')])
})

it('has exactly one h1 outside the app shell', async () => {
  await render()
  expect(
    [...document.querySelectorAll('h1')].map((heading) => heading.textContent),
  ).toEqual([i18n.t('mcp.servers.title')])
})

it('binds the JSON filename to the exported result, not the live selection', async () => {
  await render('/settings/mcp?tab=batch')
  expect(textButton('Export').disabled).toBe(true)
  const select = (id: string) =>
    click(container.querySelector<HTMLElement>(`[aria-label="Select ${id}"]`)!)
  await select('old-server')
  mocks.exportServers.mockResolvedValueOnce({
    mcpServers: { '../资料/Guide': { url: 'u' } },
  })
  await click(textButton('Export'))
  await select('new-server')
  await click(textButton('Download'))
  expect(mocks.download).toHaveBeenCalledWith(
    expect.stringContaining('../资料/Guide'),
    '资料-Guide.json',
    'application/json',
  )
  mocks.exportServers.mockResolvedValueOnce({ mcpServers: { a: {}, b: {} } })
  await click(textButton('Export'))
  await click(textButton('Download'))
  expect(mocks.download).toHaveBeenLastCalledWith(
    expect.any(String),
    expect.stringMatching(/^mcp-servers-\d+\.json$/),
    'application/json',
  )
  mocks.error.mockReturnValueOnce('export-error')
  mocks.exportServers.mockRejectedValueOnce(new Error('export rejected'))
  await click(textButton('Export'))
  expect(
    document.querySelector('textarea[aria-label="Exported configuration"]'),
  ).toBeNull()
  await click(textButton('Export'))
  expect(mocks.dismiss).toHaveBeenCalledWith('export-error')
})

it.each([false, true])(
  'selects only current rows and forgets hidden selections (phone %s)',
  async (small) => {
    phone = small
    await render('/settings/mcp?tab=batch')
    const all = () =>
      container.querySelector<HTMLElement>(
        small
          ? '[data-slot="record-list"] label [role="checkbox"]'
          : 'thead [role="checkbox"]',
      )!
    expect(all().getAttribute('aria-checked')).toBe('false')
    await click(
      container.querySelector<HTMLElement>('[aria-label="Select old-server"]')!,
    )
    expect(all().getAttribute('aria-checked')).toBe('mixed')
    await click(all())
    expect(all().getAttribute('aria-checked')).toBe('true')
    const saved = mocks.servers
    mocks.servers = [saved[1]]
    await render('/settings/mcp?tab=batch')
    expect(all().getAttribute('aria-checked')).toBe('true')
    expect(document.body.textContent).toContain('1 server selected')
    await click(textButton('Export'))
    expect(mocks.exportServers).toHaveBeenCalledExactlyOnceWith({
      mcp_ids: ['new-server'],
    })
    mocks.servers = saved
    await render('/settings/mcp?tab=batch')
    expect(all().getAttribute('aria-checked')).toBe('mixed')
    await click(all())
    await click(all())
    expect(all().getAttribute('aria-checked')).toBe('false')
    expect(textButton('Export').disabled).toBe(true)
    await click(all())
    mocks.servers = []
    await render('/settings/mcp?tab=batch')
    expect(all()).toBeNull()
    mocks.servers = saved
    await render('/settings/mcp?tab=batch')
    expect(all().getAttribute('aria-checked')).toBe('false')
  },
)
it('matches out-of-order receipts by requested server name, including renames', async () => {
  await render('/settings/mcp?tab=batch')
  const input =
    document.querySelector<HTMLTextAreaElement>('#mcp-batch-import')!
  const z = { type: 'sse', url: 'https://example.test/z' }
  const a = { type: 'sse', url: 'https://example.test/a' }
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      'value',
    )!.set!.call(input, JSON.stringify({ z, a }))
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  mocks.importServers.mockResolvedValueOnce({
    results: [
      { server: 'a', success: false, message: 'not-for-display' },
      { server: 'z', new_name: 'z_1', success: true },
    ],
  })
  await click(textButton('Import servers'))
  expect(JSON.parse(input.value)).toEqual({ a })
  expect(document.body.textContent).not.toContain('not-for-display')
  mocks.importServers.mockResolvedValueOnce({
    results: [{ server: 'a', success: true }],
  })
  await click(textButton('Import servers'))
  expect(mocks.importServers).toHaveBeenLastCalledWith({ mcpServers: { a } })
  expect(input.value).toBe('')
})

const pickConfig = async (
  sources: Pick<File, 'name' | 'type' | 'text'>[],
  directory = false,
) => {
  const input = document.querySelector<HTMLInputElement>(
    directory
      ? 'input[type="file"]:not([accept])'
      : 'input[type="file"][accept]',
  )!
  expect(input.multiple).toBe(true)
  Object.defineProperty(input, 'files', { configurable: true, value: sources })
  await act(async () => {
    input.dispatchEvent(new Event('change', { bubbles: true }))
  })
  expect(input.value).toBe('')
}
const configFile = (name: string, servers: unknown) => ({
  name,
  type: '',
  text: async () => JSON.stringify({ mcpServers: servers }),
})

it('previews a folder locally, discards an invalid folder, and retries only rejected file entries', async () => {
  await render('/settings/mcp?tab=batch')
  const old = { type: 'sse', url: 'https://example.test/old' }
  const z = {
    type: 'sse',
    url: 'https://example.test/z',
    authorization_token: 'not-on-screen',
  }
  const a = { type: 'streamable-http', url: 'https://example.test/a' }
  const folder = document.querySelector<HTMLInputElement>(
    'input[type=file]:not([accept])',
  )!
  await click(textButton('Choose folder'))
  expect(folder.hasAttribute('webkitdirectory')).toBe(true)
  await pickConfig(
    [
      configFile('a.json', { z: old }),
      configFile('mistake.json', []),
      configFile('b.json', { z }),
    ],
    true,
  )
  expect(document.body.textContent).toContain('mistake.json')
  expect(textButton('Import servers').disabled).toBe(true)
  await pickConfig(
    [
      configFile('a.json', { z: old }),
      configFile('other.csv', []),
      configFile('b.JSON', { z, a }),
    ],
    true,
  )
  expect(mocks.importServers).not.toHaveBeenCalled()
  expect(document.querySelector('#mcp-batch-import')).toBeNull()
  expect(document.body.textContent).toContain(
    i18n.t('mcp.batch.replaced', { total: 1 }),
  )
  expect(document.body.textContent).toContain(
    i18n.t('mcp.batch.skipped', { total: 1 }),
  )
  expect(document.body.textContent).not.toContain('not-on-screen')
  mocks.importServers.mockResolvedValueOnce({
    results: [
      { server: 'a', success: false },
      { server: 'z', success: true },
    ],
  })
  await click(textButton('Import servers'))
  expect(mocks.importServers).toHaveBeenCalledExactlyOnceWith({
    mcpServers: { z, a },
  })
  expect(document.body.textContent).toContain(
    i18n.t('mcp.batch.fileSummary', { files: 2, servers: 1 }),
  )
  mocks.importServers.mockResolvedValueOnce({
    results: [{ server: 'a', success: true }],
  })
  await click(textButton('Import servers'))
  expect(mocks.importServers).toHaveBeenLastCalledWith({ mcpServers: { a } })
  expect(textButton('Import servers').disabled).toBe(true)
  expect(document.querySelector('#mcp-batch-import')).toBeTruthy()
})

it('prevents stale file reads from replacing another choice or a paste draft', async () => {
  await render('/settings/mcp?tab=batch')
  const pending = Promise.withResolvers<string>()
  const delayed = { name: 'slow.json', type: '', text: () => pending.promise }
  await pickConfig([delayed])
  expect(textButton('Import servers').disabled).toBe(true)
  await click(textButton('Clear files'))
  expect(document.querySelector('#mcp-batch-import')).toBeTruthy()
  await pickConfig([delayed])
  const chosen = { type: 'sse', url: 'https://example.test/new' }
  await pickConfig([configFile('new.json', { chosen })])
  await act(async () => pending.resolve('bad json'))
  mocks.importServers.mockResolvedValueOnce({
    results: [{ server: 'chosen', success: false, message: 'never-visible' }],
  })
  await click(textButton('Import servers'))
  expect(mocks.importServers).toHaveBeenCalledExactlyOnceWith({
    mcpServers: { chosen },
  })
  expect(document.body.textContent).not.toContain('never-visible')
  expect(textButton('Import servers').disabled).toBe(false)
  mocks.importServers.mockResolvedValueOnce({ results: [] })
  await click(textButton('Import servers'))
  expect(document.body.textContent).toContain(i18n.t('mcp.batch.unconfirmed'))
  expect(textButton('Import servers').disabled).toBe(true)
  expect(mocks.success).not.toHaveBeenCalled()
})

it('withdraws a pending delete confirmation if the selection changes during refresh', async () => {
  await render('/settings/mcp?tab=batch')
  await click(container.querySelector<HTMLElement>('thead [role="checkbox"]')!)
  await click(textButton('Delete'))
  expect(document.querySelector('[role="alertdialog"]')?.textContent).toContain(
    'Delete 2 servers?',
  )
  mocks.servers = [mocks.servers[0]]
  await render('/settings/mcp?tab=batch')
  expect(document.querySelector('[role="alertdialog"]')).toBeNull()
  expect(mocks.remove).not.toHaveBeenCalled()
  await click(textButton('Delete'))
  await click(
    document.querySelector<HTMLElement>(
      '[role="alertdialog"] button:last-of-type',
    )!,
  )
  expect(mocks.remove).toHaveBeenCalledExactlyOnceWith(['old-server'])
})
