import { act, type PropsWithChildren } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { changeLanguage } from '@/locales/i18n'
import { stubNativeDialog } from '@/components/ui/__tests__/native-dialog'
import type { Document } from '@/types/api'
import { documentKeys } from '@/hooks/use-document-request'
import { clearUploads } from '../../uploads/upload-store'
import { KnowledgeDocumentsPage } from '../KnowledgeDocumentsPage'
import { KnowledgeSearchPage } from '../../KnowledgeSearchPage'

const mocks = vi.hoisted(() => ({
  list: vi.fn(),
  listByIds: vi.fn(),
  getFilter: vi.fn(),
  getKnowledge: vi.fn(),
  search: vi.fn(),
  uploadFile: vi.fn(),
  changeStatus: vi.fn(),
}))
vi.mock('@/api/knowledge', () => ({
  knowledgeAPI: {
    document: {
      uploadFile: mocks.uploadFile,
      changeStatus: mocks.changeStatus,
      list: mocks.list,
      listByIds: mocks.listByIds,
      getFilter: mocks.getFilter,
      listChunks: async () => ({ chunks: [] }),
    },
    metadata: { getKeys: async () => [] },
    retrievalTest: { test: mocks.search },
    knowledgeBase: { get: mocks.getKnowledge },
  },
}))
vi.mock('@/api/llm', () => ({
  llmAPI: { list: async () => ({}) },
}))
vi.mock('@/hooks/use-abilities', () => ({
  useAbilities: () => ({ canDownloadInTenant: () => true }),
}))
vi.mock('../generate/hooks', () => ({
  useGenerateState: () => ({
    graph: { status: 'start', traceData: null },
    raptor: { status: 'start', traceData: null },
    isActionPending: false,
    deleteConfirmOpen: false,
    deletingType: null,
    handleRun: vi.fn(),
    handlePause: vi.fn(),
    handleDeleteRequest: vi.fn(),
    handleDeleteConfirm: vi.fn(),
    handleDeleteCancel: vi.fn(),
  }),
}))
vi.mock('react-resizable-panels', () => ({
  Group: ({ children }: PropsWithChildren) => <div>{children}</div>,
  Panel: ({ children }: PropsWithChildren) => <div>{children}</div>,
  Separator: ({ 'aria-label': label }: { 'aria-label': string }) => (
    <hr aria-label={label} />
  ),
}))

const doc = (id: string, overrides: Partial<Document> = {}): Document =>
  ({
    id,
    name: `${id}.pdf`,
    type: 'pdf',
    suffix: 'pdf',
    size: 2048,
    kb_id: 'kb',
    status: '1',
    run: '3',
    chunk_num: 12,
    token_num: 3400,
    created_by: 'user',
    nickname: 'Ada',
    create_date: '2026-11-10T08:00:00',
    update_date: '2026-11-10T08:00:00',
    create_time: 0,
    update_time: 0,
    parser_id: 'naive',
    progress: 1,
    progress_msg: 'Parsed.\n[ERROR] Page 3 skipped',
    process_begin_at: '',
    process_duration: 0,
    meta_fields: { author: 'Ada' },
    ...overrides,
  }) as Document

let root: Root
let container: HTMLDivElement
let client: QueryClient
let nativeDialog: ReturnType<typeof stubNativeDialog>
const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20))
  })
const panel = () =>
  container.querySelector<HTMLElement>(
    '[data-workspace-detail] [data-context-panel]',
  )

async function render(entry = '/knowledge/kb/documents') {
  const router = createMemoryRouter(
    [
      {
        path: '/knowledge/:id/documents',
        element: <KnowledgeDocumentsPage />,
      },
      {
        path: '/knowledge/:id/search',
        element: <KnowledgeSearchPage />,
      },
      {
        path: '/knowledge/:id/documents/:docId/chunks',
        element: <h1>Chunks</h1>,
      },
    ],
    { initialEntries: [entry] },
  )
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    ),
  )
  await settle()
  await settle()
  return router
}

beforeEach(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  nativeDialog = stubNativeDialog()
  Object.values(mocks).forEach((mock) => mock.mockReset())
  mocks.listByIds.mockResolvedValue([])
  mocks.search.mockResolvedValue({ total: 0, chunks: [], doc_aggs: [] })
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
    () => ({
      width: 1400,
      height: 900,
      x: 0,
      y: 0,
      top: 0,
      left: 0,
      right: 1400,
      bottom: 900,
      toJSON() {},
    }),
  )
  mocks.list.mockResolvedValue({
    docs: [doc('report'), doc('notes', { run: '4', chunk_num: 0 })],
    total: 2,
  })
  mocks.getFilter.mockResolvedValue({
    filter: { suffix: { pdf: 2 }, run_status: { '3': 1, '4': 1 } },
    total: 2,
  })
  mocks.getKnowledge.mockResolvedValue({
    id: 'kb',
    name: 'Manuals',
    tenant_id: 'tenant',
    chunk_num: 12,
    doc_num: 2,
  })
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  await changeLanguage('en-US')
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  clearUploads()
  client.clear()
  container.remove()
  nativeDialog.restore()
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
})

const menuItems = () =>
  [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].map((item) =>
    item.textContent?.trim(),
  )
async function openRowMenu(name: string) {
  const trigger = container.querySelector<HTMLButtonElement>(
    `button[aria-label="More actions for ${name}"]`,
  )!
  await act(async () => {
    trigger.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }),
    )
  })
}

it('shows six default columns and opens a row in the Inspector without leaving the page', async () => {
  const router = await render()
  const headers = [...container.querySelectorAll('thead th')]
    .map((cell) => cell.textContent?.trim())
    .filter(Boolean)
  // Six data columns in the board's order, then the hidden row-actions header.
  expect(headers).toEqual([
    'File name',
    'Chunks',
    'Parser',
    'Task status',
    'Created at',
    'Enabled',
    'Actions',
  ])
  expect(panel()).toBeNull()

  const row = [...container.querySelectorAll('tbody tr')].find((tr) =>
    tr.textContent?.includes('report.pdf'),
  )!
  await act(async () =>
    (row.querySelector('td:nth-child(3)') as HTMLElement).click(),
  )
  expect(router.state.location.pathname).toBe('/knowledge/kb/documents')
  expect(document.querySelector('[role="dialog"]')).toBeNull()
  expect(panel()?.querySelector('h2')?.textContent).toBe('report.pdf')
  expect(panel()?.textContent).toContain('Ada')
  expect(panel()?.textContent).toContain('author')
  expect(
    panel()?.querySelector('[data-slot="document-parse-log"] .text-danger-fg')
      ?.textContent,
  ).toBe('[ERROR] Page 3 skipped')
  expect(row.getAttribute('aria-current')).toBe('true')
})

it('says when a document was added in the time of its reader', async () => {
  vi.stubEnv('TZ', 'Asia/Shanghai')
  const added = Date.now() - 3 * 60_000
  // As the service sends it: a UTC clock time that does not say so.
  const create_date = new Date(added).toISOString().replace('Z', '')
  mocks.list.mockResolvedValue({
    docs: [doc('report', { create_time: added, create_date })],
    total: 1,
  })
  await render()
  const time = container.querySelector('tbody time')!
  expect(time.textContent).toBe('3 minutes ago')
  expect(time.getAttribute('datetime')).toBe(new Date(added).toISOString())
  const exact = time.getAttribute('title')!
  expect(exact).toContain(String(new Date(added).getMinutes()).padStart(2, '0'))
  await act(async () =>
    container.querySelector<HTMLElement>('tbody td:nth-child(3)')!.click(),
  )
  expect(panel()?.textContent).toContain(exact)
})

it('links the file name to its chunks page', async () => {
  const router = await render()
  const name = [...container.querySelectorAll('tbody a')].find(
    (link) => link.textContent === 'report.pdf',
  ) as HTMLAnchorElement
  expect(name.getAttribute('href')).toBe(
    '/knowledge/kb/documents/report/chunks',
  )
  await act(async () => name.click())
  expect(router.state.location.pathname).toBe(
    '/knowledge/kb/documents/report/chunks',
  )
})

it('keeps every row action in one menu, with the Inspector reachable from the keyboard', async () => {
  const router = await render()
  await openRowMenu('notes.pdf')
  expect(menuItems()).toEqual([
    'View chunks',
    'Preview original',
    'View details',
    'Rename document',
    'Configure parser',
    'Edit metadata',
    'Re-parse',
    'Download document',
    'Delete document. This cannot be undone.',
  ])
  const preview = document.querySelector<HTMLAnchorElement>(
    '[role="menuitem"][href]',
  )!
  expect(preview.getAttribute('href')).toBe(
    '/document/notes/preview?name=notes.pdf&extension=pdf',
  )
  expect(preview.getAttribute('target')).toBe('_blank')
  const details = [
    ...document.querySelectorAll<HTMLElement>('[role="menuitem"]'),
  ].find((item) => item.textContent?.trim() === 'View details')!
  await act(async () => details.click())
  expect(panel()?.querySelector('h2')?.textContent).toBe('notes.pdf')
  await act(async () =>
    panel()!
      .querySelector<HTMLButtonElement>('button[aria-label="View chunks"]')!
      .click(),
  )
  expect(router.state.location.pathname).toBe(
    '/knowledge/kb/documents/notes/chunks',
  )
})

it('summarises parse states, offers a retry on failures and shows parse steps', async () => {
  await render()
  const summary = container.querySelector(
    '[data-slot="document-status-summary"]',
  )!
  expect(
    [...summary.querySelectorAll('li')].map((item) => item.textContent),
  ).toEqual(['1 Completed', '1 Failed'])
  const failed = container.querySelector('[data-status="4"]')!
  expect(failed.textContent).toContain('Failed')
  expect(failed.querySelector('button')?.getAttribute('aria-label')).toBe(
    'Retry: notes.pdf',
  )

  const row = [...container.querySelectorAll('tbody tr')].find((tr) =>
    tr.textContent?.includes('report.pdf'),
  )!
  await act(async () =>
    (row.querySelector('td:nth-child(4)') as HTMLElement).click(),
  )
  const steps = [
    ...panel()!.querySelectorAll<HTMLElement>(
      '[data-slot="document-parse-steps"] li',
    ),
  ].map((step) => [step.dataset.state, step.textContent])
  expect(steps).toEqual([
    ['done', 'Parsed.'],
    ['error', '[ERROR] Page 3 skipped'],
  ])
})

async function dropFiles(target: Element, files: File[]) {
  const drop = new Event('drop', { bubbles: true, cancelable: true })
  Object.assign(drop, {
    dataTransfer: {
      types: ['Files'],
      items: files.map((file) => ({ kind: 'file', getAsFile: () => file })),
      files,
    },
  })
  await act(async () => void target.dispatchEvent(drop))
  return drop
}
// The dialog's code arrives with its first use.
const openDialog = () =>
  vi.waitFor(
    async () => {
      await settle()
      const dialog = document.querySelector('dialog[open]')
      expect(dialog).not.toBeNull()
      return dialog!
    },
    { timeout: 20_000 },
  )

it('uploads files dropped anywhere on the page without opening a dialog', async () => {
  mocks.uploadFile.mockReturnValue(new Promise(() => {}))
  await render()
  const file = new File(['hello'], 'dropped.md', { type: 'text/markdown' })
  await dropFiles(container.querySelector('tbody tr')!, [file])
  await settle()
  expect(document.querySelector('dialog[open]')).toBeNull()
  expect(mocks.uploadFile).toHaveBeenCalledExactlyOnceWith(
    'kb',
    file,
    expect.objectContaining({ parser_config: undefined }),
  )
})

it('ignores files dropped beside an open dialog, and so does the browser', async () => {
  await render()
  await act(async () =>
    container
      .querySelector<HTMLElement>('[data-slot="document-drop-hint"]')!
      .click(),
  )
  await openDialog()
  const event = await dropFiles(container.querySelector('tbody tr')!, [
    new File(['hello'], 'missed.md'),
  ])
  await settle()
  expect(event.defaultPrevented).toBe(true)
  expect(mocks.uploadFile).not.toHaveBeenCalled()
})

it('takes spreadsheets dropped on a table base through the dialog for their column roles', async () => {
  mocks.getKnowledge.mockResolvedValue({
    id: 'kb',
    name: 'Manuals',
    tenant_id: 'tenant',
    parser_id: 'table',
  })
  await render()
  await dropFiles(container, [new File(['a,b\n1,2'], 'prices.csv')])
  const dialog = await openDialog()
  expect(dialog.textContent).toContain('prices.csv')
  expect(mocks.uploadFile).not.toHaveBeenCalled()
})

it('opens the upload dialog once for the create flow import step', async () => {
  const router = await render('/knowledge/kb/documents?import=1&status=4')
  const dialog = await openDialog()
  expect(dialog.textContent).toContain('Upload documents')
  // Only the one-time flag goes; the filters stay.
  expect(router.state.location.search).toBe('?status=4')
})

it('keeps what was switched for a document that is no longer on the page', async () => {
  mocks.changeStatus.mockResolvedValue({ report: { status: '0' } })
  const router = await render()
  await act(async () =>
    container.querySelector<HTMLElement>('tbody tr td:nth-child(3)')!.click(),
  )
  mocks.list.mockResolvedValue({ docs: [doc('other')], total: 21 })
  await act(async () => void router.navigate('/knowledge/kb/documents?page=2'))
  await settle()
  expect(panel()?.textContent).toContain('report.pdf')
  const toggle = panel()!.querySelector<HTMLElement>('[role="switch"]')!
  expect(toggle.getAttribute('aria-checked')).toBe('true')
  await act(async () => toggle.click())
  await settle()
  await settle()
  expect(toggle.getAttribute('aria-busy')).toBeNull()
  expect(toggle.getAttribute('aria-checked')).toBe('false')
})

function findButton(parent: ParentNode, label: string) {
  return [...parent.querySelectorAll('button')].find(
    (button) => button.textContent?.trim() === label,
  )
}

const toolbar = '[data-slot="bulk-action-bar"]'
async function selectFirstRow() {
  const first = container.querySelector<HTMLElement>('tbody [role="checkbox"]')!
  await act(async () => first.click())
  expect(container.querySelector(toolbar)).not.toBeNull()
}

it('status shortcuts filter on the server and never expose a previous selection while the response is pending', async () => {
  await render()
  await selectFirstRow()
  const failed = findButton(container, '1 Failed')!
  const pending = Promise.withResolvers<{ docs: Document[]; total: number }>()
  mocks.list.mockReturnValueOnce(pending.promise)
  await act(async () => failed.click())
  expect(mocks.list).toHaveBeenLastCalledWith(
    expect.objectContaining({
      kb_id: 'kb',
      page: 1,
      filter_params: expect.objectContaining({ run_status: ['4'] }),
    }),
  )
  expect(failed.getAttribute('aria-pressed')).toBe('true')
  expect(container.querySelector(toolbar)).toBeNull()
  // The rows on screen answer the previous filter: readable, never usable.
  const stale = container.querySelector('tbody')!
  expect(stale.querySelectorAll('tr')).toHaveLength(2)
  expect(stale.closest('[inert]')?.getAttribute('aria-busy')).toBe('true')
  await act(async () =>
    stale.querySelector<HTMLElement>('[role="checkbox"]')!.click(),
  )
  expect(container.querySelector(toolbar)).toBeNull()
  await act(async () =>
    pending.resolve({ docs: [doc('notes', { run: '4' })], total: 1 }),
  )
  await settle()
  expect(container.querySelector('[inert]')).toBeNull()
  expect(container.querySelector('tbody tr')?.textContent).toContain(
    'notes.pdf',
  )
  await act(async () => failed.click())
  expect(failed.getAttribute('aria-pressed')).toBe('false')
  expect(container.querySelectorAll('tbody tr')).toHaveLength(2)
})

it.each([
  ['5', 'Queued'],
  ['9', 'Status 9'],
])(
  'preserves missing metadata and status %s (%s) when toggling a parse status',
  async (status, label) => {
    mocks.getFilter.mockResolvedValue({
      filter: {
        run_status: { [status]: 1, '4': 2 },
        metadata: { empty_metadata: { true: 3 } },
      },
    })
    await render()
    const summary = container.querySelector(
      '[data-slot="document-status-summary"]',
    )!
    const options = summary.querySelectorAll('button')
    expect(options).toHaveLength(3)
    expect(options[1].textContent).toContain(label)
    for (const option of [options[1], options[2], options[0]]) {
      await act(async () => option.click())
    }
    expect(mocks.list.mock.lastCall?.[0].filter_params).toMatchObject({
      run_status: [status, '4'],
      return_empty_metadata: true,
    })
    await act(async () => options[0].click())
    expect(
      [...options].map((button) => button.getAttribute('aria-pressed')),
    ).toEqual(['false', 'true', 'true'])
    // Returning to this combination is a cache hit. Refresh the active query.
    await act(async () => {
      await client.invalidateQueries({
        queryKey: documentKeys.datasetLists('kb'),
      })
    })
    expect(mocks.list.mock.lastCall?.[0].filter_params).toMatchObject({
      run_status: [status],
      return_empty_metadata: true,
    })
  },
)

it('shows only observed percentages and refreshes facets when a parse finishes', async () => {
  mocks.list.mockResolvedValue({
    docs: [
      doc('active', { run: '1', progress: -1 }),
      doc('queued', { run: '1', progress: 0 }),
    ],
    total: 2,
  })
  mocks.getFilter.mockResolvedValueOnce({ filter: { run_status: { '1': 2 } } })
  await render()
  const rows = container.querySelectorAll('tbody tr')
  expect(rows[0].textContent).toContain('Running')
  expect(rows[0].textContent).not.toContain('%')
  expect(rows[1].textContent).toContain('0%')
  expect(mocks.getFilter).toHaveBeenCalledTimes(1)
  mocks.list.mockResolvedValue({
    docs: [doc('active'), doc('queued', { run: '4' })],
    total: 2,
  })
  await act(async () => {
    await client.invalidateQueries({
      queryKey: documentKeys.datasetLists('kb'),
    })
  })
  await settle()
  await settle()
  expect(mocks.getFilter).toHaveBeenCalledTimes(2)
  expect(findButton(container, '1 Failed')).toBeDefined()
})

it.each([
  { run: '1' },
  { run: '4' },
  { chunk_num: 0 },
  { status: '0' },
  { kb_id: 'other' },
])(
  'does not offer a scoped test for an ineligible row %j',
  async (overrides) => {
    mocks.list.mockResolvedValue({
      docs: [doc('ineligible', overrides)],
      total: 1,
    })
    await render()
    await act(async () =>
      container.querySelector<HTMLElement>('tbody td:nth-child(3)')!.click(),
    )
    expect(panel()?.querySelector('h2')?.textContent).toBe('ineligible.pdf')
    expect(
      findButton(panel()!, 'Test retrieval in this document'),
    ).toBeUndefined()
    expect(mocks.search).not.toHaveBeenCalled()
  },
)

it('hands only IDs to retrieval, waits for a real submit, and reapplies settings to the submitted question', async () => {
  const router = await render()
  await act(async () =>
    container.querySelector<HTMLElement>('tbody td:nth-child(3)')!.click(),
  )
  await act(async () =>
    findButton(panel()!, 'Test retrieval in this document')!.click(),
  )
  await settle()
  expect(router.state.location.pathname).toBe('/knowledge/kb/search')
  expect(router.state.location.search).toBe('')
  expect(router.state.location.state).toEqual({
    retrievalSource: { kbId: 'kb', docId: 'report' },
  })
  const input = container.querySelector('textarea')!
  const scope = document.getElementById(
    input.getAttribute('aria-describedby')!,
  )!
  expect(scope.textContent).toContain('report.pdf')
  const fill = (text: string) =>
    act(async () => {
      Object.getOwnPropertyDescriptor(
        HTMLTextAreaElement.prototype,
        'value',
      )!.set!.call(input, text)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
  const enter = (extra: KeyboardEventInit = {}) =>
    act(async () => {
      input.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'Enter',
          bubbles: true,
          cancelable: true,
          ...extra,
        }),
      )
    })
  await fill('First question')
  await enter({ isComposing: true })
  await enter({ keyCode: 229 })
  await enter({ shiftKey: true })
  await enter({ repeat: true })
  expect(mocks.search).not.toHaveBeenCalled()
  await enter()
  expect(mocks.search).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({
      kb_ids: ['kb'],
      doc_ids: ['report'],
      question: 'First question',
    }),
    { signal: expect.any(AbortSignal) },
  )
  expect(container.textContent).toContain('No relevant results')
  await fill('Unsent question')
  await act(async () => findButton(container, 'Settings')!.click())
  const sheet = document.querySelector('[role="dialog"]')!
  await act(async () => findButton(sheet, 'Apply')!.click())
  expect(mocks.search).toHaveBeenCalledTimes(2)
  expect(mocks.search.mock.lastCall?.[0]).toMatchObject({
    question: 'First question',
    doc_ids: ['report'],
  })
  expect(input.value).toBe('Unsent question')
  await act(async () =>
    findButton(container, 'Clear document restriction')!.click(),
  )
  expect(mocks.search.mock.lastCall?.[0]).toMatchObject({
    question: 'First question',
    doc_ids: null,
  })
  expect(input.value).toBe('Unsent question')
  // With no matches in the broader search, the starting file is still selectable.
  await act(async () => findButton(container, 'Document filter')!.click())
  const docLabel = container.querySelector<HTMLLabelElement>(
    'label[for="search-document-report"]',
  )!
  expect(docLabel.textContent).toBe('report.pdf')
  await act(async () => docLabel.click())
  expect(mocks.search.mock.lastCall?.[0]).toMatchObject({
    question: 'First question',
    doc_ids: ['report'],
  })
})

it('a completed parse does not silently broaden a running-only view', async () => {
  mocks.list.mockResolvedValue({ docs: [doc('job', { run: '1' })], total: 1 })
  mocks.getFilter.mockResolvedValueOnce({ filter: { run_status: { '1': 1 } } })
  await render()
  await act(async () => findButton(container, '1 Running')!.click())
  await settle()
  mocks.list.mockResolvedValue({ docs: [], total: 0 })
  await act(async () => {
    await client.invalidateQueries({
      queryKey: documentKeys.datasetLists('kb'),
    })
  })
  await settle()
  await settle()
  expect(mocks.getFilter).toHaveBeenCalledTimes(2)
  const selected = container.querySelector(
    '[data-slot="document-status-summary"] [aria-pressed="true"]',
  )
  expect(selected?.textContent).toBe('Running')
  expect(mocks.list.mock.lastCall?.[0].filter_params.run_status).toEqual(['1'])
  expect(container.querySelector('tbody tr')).toBeNull()
})

it('changing pages cannot leave a hidden selection available to bulk commands', async () => {
  mocks.list.mockImplementation(async ({ page }) => ({
    docs: [doc(page === 1 ? 'first' : 'second')],
    total: 21,
  }))
  await render()
  await selectFirstRow()
  await act(async () =>
    container.querySelector<HTMLElement>('button[aria-label="Next"]')!.click(),
  )
  await settle()
  expect(container.textContent).toContain('second.pdf')
  expect(container.querySelector(toolbar)).toBeNull()
})

it('opens the current parse log from a running or failed row without navigating to chunks', async () => {
  mocks.list.mockResolvedValue({
    docs: [
      doc('active', {
        run: '1',
        progress: 0.425,
        progress_msg: 'Extracting tables',
      }),
      doc('failed', {
        run: '4',
        progress: -1,
        progress_msg: '[ERROR] Embedding failed',
      }),
    ],
    total: 2,
  })
  const router = await render()
  const logs = [
    ...container.querySelectorAll<HTMLButtonElement>(
      'tbody button[aria-label*="Parse log"]',
    ),
  ]
  expect(logs).toHaveLength(2)
  expect(logs[0].getAttribute('aria-label')).toContain('active.pdf')
  await act(async () => logs[0].click())
  expect(panel()?.textContent).toContain('Extracting tables')
  await act(async () => logs[1].click())
  expect(panel()?.textContent).toContain('Embedding failed')
  expect(panel()?.textContent).not.toContain('Extracting tables')
  expect(router.state.location.pathname).toBe('/knowledge/kb/documents')
})

it('shows a cancellation after queue history and preserves the raw log', async () => {
  const marker = '[cancel_requested] Task stopped by user.'
  mocks.list.mockResolvedValue({
    docs: [
      doc('cancelled', {
        run: '2',
        progress: 0,
        progress_msg: '10:20:00 In queue\n10:20:05 ' + marker,
      }),
    ],
    total: 1,
  })
  await render()
  await act(async () =>
    container.querySelector<HTMLElement>('tbody td:nth-child(3)')!.click(),
  )
  const steps = panel()!.querySelector('[data-slot="document-parse-steps"]')!
  expect(steps.textContent).toContain('In queue')
  expect(steps.lastElementChild?.getAttribute('data-state')).toBe('cancelled')
  expect(steps.lastElementChild?.textContent).toContain('Cancelled')
  expect(steps.lastElementChild?.textContent).toContain('10:20:05')
  expect(panel()!.querySelector('details')?.textContent).toContain(marker)
})

it('refreshes the open parse log by ID off page without replacing it with an unrelated document', async () => {
  const running = doc('active', {
    run: '1',
    progress: 0.2,
    progress_msg: 'Starting task',
  })
  mocks.list.mockResolvedValue({ docs: [running], total: 21 })
  mocks.listByIds.mockResolvedValue([running])
  const router = await render()
  expect(mocks.listByIds).not.toHaveBeenCalled()
  await act(async () =>
    container
      .querySelector<HTMLButtonElement>(
        'tbody button[aria-label*="Parse log"]',
      )!
      .click(),
  )
  await settle()
  expect(mocks.listByIds).toHaveBeenCalledExactlyOnceWith('kb', ['active'])
  mocks.list.mockResolvedValue({ docs: [doc('unrelated')], total: 21 })
  await act(async () => void router.navigate('/knowledge/kb/documents?page=2'))
  await settle()
  mocks.listByIds.mockResolvedValue([
    doc('unrelated'),
    doc('active', { run: '3', progress_msg: 'Indexing done', chunk_num: 47 }),
  ])
  await act(async () => {
    await client.invalidateQueries({
      queryKey: documentKeys.byIds('kb', ['active']),
    })
  })
  await settle()
  expect(panel()?.textContent).toContain('active.pdf')
  expect(panel()?.textContent).toContain('Indexing done')
  expect(panel()?.textContent).toContain('47')
  expect(panel()?.textContent).not.toContain('unrelated.pdf')
  expect(panel()?.textContent).not.toContain('Starting task')
})
