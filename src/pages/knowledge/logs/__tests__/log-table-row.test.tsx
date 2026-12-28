import { createInstance } from 'i18next'
import { I18nextProvider } from 'react-i18next'
import { renderToStaticMarkup } from 'react-dom/server'
import { act, useEffect, type PropsWithChildren } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Routes, Route, useNavigate } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { knowledgeAPI } from '@/api/knowledge'
import { setProductLanguage } from '@/locales/i18n'
import { KnowledgeLogsPage } from '../KnowledgeLogsPage'
import { useLogListState } from '../hooks/use-log-list-state'
import en from '@/locales/en-US/knowledge'
import zh from '@/locales/zh-CN/knowledge'
import { useLogInspectorPanel } from '../components/log-inspector'
import { LogTableRow } from '../components/log-table-row'
import { LogTabType } from '../constants'

// The page always mounts its Inspector; jsdom has no ResizeObserver.
vi.mock('react-resizable-panels', () => ({
  Group: ({ children }: PropsWithChildren) => <div>{children}</div>,
  Panel: ({ children }: PropsWithChildren) => <div>{children}</div>,
  Separator: () => <hr />,
}))

async function render(
  taskType: string,
  language: string,
  tab = LogTabType.DATASET_LOGS,
) {
  const i18n = createInstance()
  await i18n.init({
    lng: language,
    resources: { en: { translation: en }, zh: { translation: zh } },
  })
  return renderToStaticMarkup(
    <I18nextProvider i18n={i18n}>
      <table>
        <tbody>
          <LogTableRow
            item={{
              id: 'log',
              task_type: taskType,
              operation_status: '3',
              pipeline_title: 'naive',
            }}
            activeTab={tab}
            onViewDetail={() => {}}
          />
        </tbody>
      </table>
    </I18nextProvider>,
  )
}

describe('dataset processing type display', () => {
  for (const [language, label] of [
    ['en', 'Knowledge graph'],
    ['zh', '知识图谱'],
  ]) {
    for (const type of ['GraphRAG', 'Graph', 'StructureGraph']) {
      it(`${language} renders ${type} with a graph icon and translated label`, async () => {
        const html = await render(type!, language!)
        expect(html).toContain(label)
        expect(html).toContain('lucide-network')
        expect(html).toContain('aria-hidden="true"')
      })
    }
  }
  it('names a dataset mind map in the reader’s language', async () => {
    expect(await render('StructureMindmap', 'en')).toContain('Mind map')
    expect(await render('StructureMindmap', 'zh')).toContain('思维导图')
  })
  it('names what a file log did, and keeps RAPTOR and unknown types as they are', async () => {
    for (const type of ['RAPTOR', 'future-task']) {
      const html = await render(type, 'en')
      expect(html).toContain(type)
      expect(html).not.toContain('lucide-network')
    }
    const file = await render('Parse', 'zh', LogTabType.FILE_LOGS)
    expect(file).toContain('解析')
    // The method it was read with, in the reader's language.
    expect(file).toContain('通用')
    // The record's number is for support, not for the list.
    expect(file).not.toContain('>log<')
  })
})

Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true)
let root: Root
let container: HTMLDivElement
let client: QueryClient
let state: ReturnType<typeof useLogListState>
let navigate: ReturnType<typeof useNavigate>
function Harness() {
  const current = useLogListState(LogTabType.FILE_LOGS)
  useEffect(() => {
    state = current
  }, [current])
  return null
}
function Navigation() {
  const current = useNavigate()
  useEffect(() => {
    navigate = current
  }, [current])
  return null
}
const settle = async () => {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 10))
  })
}
const mount = async (page = false) => {
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/knowledge/a/logs']}>
          <Navigation />
          <Routes>
            <Route
              path="/knowledge/:id/logs"
              element={page ? <KnowledgeLogsPage /> : <Harness />}
            />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  )
  await settle()
}

describe('log pagination request ownership', () => {
  beforeEach(async () => {
    await setProductLanguage('en-US')
    container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    vi.spyOn(knowledgeAPI.logs, 'listFileLogs').mockResolvedValue({
      logs: [
        {
          id: 'log',
          operation_status: '3',
          create_date: '',
          create_time: 0,
          document_id: 'doc',
          document_name: 'report',
          document_suffix: '',
          document_type: '',
          dsl: {},
          path: [],
          task_id: 'task',
          name: 'log',
          kb_id: 'a',
          parser_id: '',
          pipeline_id: '',
          pipeline_title: '',
          avatar: '',
          process_begin_at: null,
          process_duration: 0,
          progress: 1,
          progress_msg: '',
          status: '1',
          task_type: '',
          tenant_id: 'tenant',
          update_date: '',
          update_time: 0,
        },
      ],
      total: 100,
    })
    vi.spyOn(knowledgeAPI.logs, 'listDatasetLogs').mockResolvedValue({
      logs: [],
      total: 0,
    })
    vi.spyOn(knowledgeAPI.logs, 'getSummary').mockResolvedValue({
      doc_num: 1,
      chunk_num: 1,
      token_num: 0,
      status: {
        unstart_count: 0,
        cancel_count: 0,
        running_count: 0,
        done_count: 1,
        fail_count: 0,
      },
    })
  })
  afterEach(async () => {
    await act(async () => root.unmount())
    container.remove()
    client.clear()
    vi.restoreAllMocks()
  })
  it('loads file details by both IDs and ignores an incomplete selection', async () => {
    const fetch = vi
      .spyOn(knowledgeAPI.logs, 'get')
      .mockImplementation(async (kb, id) => {
        const { logs } = await knowledgeAPI.logs.listFileLogs({ kb_id: kb })
        const dsl =
          kb === 'a'
            ? {
                components: {
                  File: {
                    obj: { component_name: 'File' },
                    downstream: ['Parser:initial'],
                  },
                  'Parser:initial': {
                    obj: {
                      component_name: 'Parser',
                      params: {
                        setups: {
                          pdf: { output_format: 'markdown' },
                          doc: { output_format: 'markdown' },
                          unknown: { output_format: 'private setup' },
                          'text&code': {
                            output_format: 'json',
                            prompt: 'hidden prompt',
                          },
                        },
                        pdf: { output_format: 'json', prompt: 'hidden prompt' },
                        doc: { suffix: ['doc'] },
                        spreadsheet: { output_format: 'html' },
                        outputs: {
                          output_format: 'private',
                          json: { value: 'private result' },
                        },
                        runtime: { output_format: 'private trace' },
                      },
                    },
                  },
                },
                history: ['private history'],
              }
            : {}
        return {
          ...logs[0]!,
          id,
          kb_id: kb,
          dsl,
          progress_msg: 'Full record ' + kb,
        }
      })
    function OpenDetail({ logId }: { logId: string }) {
      const panel = useLogInspectorPanel({
        open: true,
        selectedLog: { id: logId, operation_status: '3' },
        activeTab: LogTabType.FILE_LOGS,
        openDetail: vi.fn(),
        closeDetail: vi.fn(),
      })
      return <>{panel.content}</>
    }
    await act(async () =>
      root.render(
        <QueryClientProvider client={client}>
          <MemoryRouter initialEntries={['/no-dataset']}>
            <Navigation />
            <Routes>
              <Route
                path="/no-dataset"
                element={<OpenDetail logId="shared" />}
              />
              <Route path="/missing/:id" element={<OpenDetail logId="" />} />
              <Route
                path="/valid/:id"
                element={<OpenDetail logId="shared" />}
              />
            </Routes>
          </MemoryRouter>
        </QueryClientProvider>,
      ),
    )
    await act(async () => navigate('/missing/a'))
    expect(fetch).not.toHaveBeenCalled()
    for (const kb of ['a', 'b']) {
      await act(async () => navigate('/valid/' + kb))
      await settle()
      expect(fetch).toHaveBeenLastCalledWith(kb, 'shared')
      expect(container.textContent).toContain('Full record ' + kb)
      const definition = container.querySelector('details')
      if (kb === 'a') {
        expect(definition?.textContent).toContain('File → Parser')
        expect(definition?.textContent).toContain('text&code → json')
        expect(definition?.textContent).toContain('pdf → json')
        expect(definition?.textContent).toContain('spreadsheet → html')
        expect(definition?.textContent).not.toContain('→ markdown')
        expect(container.textContent).not.toMatch(/private|hidden prompt/)
        expect(definition?.querySelector('button,textarea,input')).toBeNull()
      } else expect(definition).toBeNull()
    }
    expect(container.textContent).not.toContain('Full record a')
  })
  it('keeps filters, accepts omitted or same size, and resets a changed size atomically', async () => {
    await mount()
    await act(async () => {
      state.handleFilterSubmit({ operation_status: ['3'] })
      state.handleSearchChange({ target: { value: 'report' } } as any)
      state.handlePaginationChange(4)
    })
    await settle()
    expect(state.pagination).toMatchObject({ page: 4, pageSize: 10 })
    await act(async () => state.handlePaginationChange(5, 10))
    await settle()
    expect(state.pagination.page).toBe(5)
    vi.mocked(knowledgeAPI.logs.listFileLogs).mockClear()
    await act(async () => state.handlePaginationChange(5, 50))
    await settle()
    expect(state.pagination).toMatchObject({ page: 1, pageSize: 50 })
    expect(knowledgeAPI.logs.listFileLogs).toHaveBeenCalledExactlyOnceWith({
      kb_id: 'a',
      page: 1,
      page_size: 50,
      keywords: 'report',
      operation_status: ['3'],
    })
  })
  it('rejects malformed pagination without requesting or changing state', async () => {
    await mount()
    vi.mocked(knowledgeAPI.logs.listFileLogs).mockClear()
    for (const [page, size] of [
      [0, undefined],
      [-1, undefined],
      [1.5, undefined],
      [NaN, undefined],
      [Infinity, undefined],
      [2, 0],
      [2, -1],
      [2, 12],
      [2, NaN],
      [2, Infinity],
    ]) {
      await act(async () => state.handlePaginationChange(page!, size))
    }
    await settle()
    expect(state.pagination).toMatchObject({ page: 1, pageSize: 10 })
    expect(knowledgeAPI.logs.listFileLogs).not.toHaveBeenCalled()
  })
  it('lists the logs on a phone with their status, and opens one from its row', async () => {
    vi.stubGlobal('matchMedia', (query: string) =>
      Object.assign(new EventTarget(), {
        matches: query === '(width < 48rem)',
      }),
    )
    const [log] = (await knowledgeAPI.logs.listFileLogs({ kb_id: 'a' })).logs
    const get = vi.spyOn(knowledgeAPI.logs, 'get').mockResolvedValue(log!)
    try {
      await mount(true)
      const list = container.querySelector('ul[aria-label="File logs"]')!
      expect(container.querySelector('table')).toBeNull()
      const row = list.querySelector('li')!
      expect(row.textContent).toMatch(/report.*Succeeded.*Start time/)
      await act(async () => row.querySelector('button')!.click())
      await settle()
      expect(get).toHaveBeenCalledWith('a', 'log')
      expect(row.getAttribute('aria-current')).toBe('true')
      // Its ID comes last, to be copied for whoever looks into it.
      const facts = [...document.querySelectorAll('dl')].at(-1)!
      expect(facts.textContent).toBe('Log IDlog')
      const write = vi.fn().mockResolvedValue(undefined)
      vi.stubGlobal('isSecureContext', true)
      vi.stubGlobal('navigator', { clipboard: { writeText: write } })
      await act(async () =>
        facts
          .querySelector<HTMLElement>('button[aria-label="Copy log ID"]')!
          .click(),
      )
      expect(write).toHaveBeenCalledExactlyOnceWith('log')
    } finally {
      vi.unstubAllGlobals()
    }
  })
  it('uses the real Next button and resets the new dataset before its first request', async () => {
    await mount(true)
    const next = () =>
      Array.from(container.querySelectorAll('button')).find(
        (button) => button.getAttribute('aria-label') === 'Next',
      )!
    await act(async () => next().click())
    await settle()
    expect(knowledgeAPI.logs.listFileLogs).toHaveBeenLastCalledWith(
      expect.objectContaining({ kb_id: 'a', page: 2, page_size: 10 }),
    )
    const search = () =>
      container.querySelector<HTMLInputElement>('input[type="search"]')!
    const input = search()
    await act(async () => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value',
      )!.set!.call(input, 'private-search')
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await settle()
    expect(search().value).toBe('private-search')
    await act(async () => next().click())
    await settle()
    vi.mocked(knowledgeAPI.logs.listFileLogs).mockClear()
    await act(async () => navigate('/knowledge/b/logs'))
    await settle()
    expect(knowledgeAPI.logs.listFileLogs).toHaveBeenCalledExactlyOnceWith({
      kb_id: 'b',
      page: 1,
      page_size: 10,
      keywords: '',
      operation_status: undefined,
    })
    expect(search().value).toBe('')
  })
})
