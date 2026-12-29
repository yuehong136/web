import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { agentAPI } from '@/api/agent'
import { knowledgeAPI } from '@/api/knowledge'
import i18n, { setProductLanguage } from '@/locales/i18n'
import type { KnowledgeBase } from '@/types/api'
import type { AgentFlow } from '@/types/agent'
import {
  clearUploads,
  uploadStore,
  watchUploads,
} from '../../uploads/upload-store'
import { useDocumentPageModals } from '../hooks/use-document-page-modals'
import { useDocumentUpload } from '../hooks/use-document-upload'
import { DocumentPageModals } from '../components/document-page-modals'
import { isTableFile, pipelineTableUpload } from '../table-upload-config'

const pipelineId = 'a'.repeat(32)
const structured = { output_format: 'json', column_mode: 'auto' }
const tsv = () => new File(['code\tcode\tcode_2\n1\t2\t3'], 'rows.tsv')
const graph = (sheet: Record<string, unknown>, chunker = 'TokenChunker') => ({
  components: {
    'Parser:p': {
      obj: {
        component_name: 'Parser',
        params: { setups: { spreadsheet: sheet } },
      },
      downstream: ['step'],
    },
    step: { obj: { component_name: chunker }, downstream: [] },
    // Unconnected tables cannot turn a generic parser into a structured one.
    unused: { obj: { component_name: 'TableChunker' } },
  },
})
const detail = (sheet: Record<string, unknown> = structured) =>
  ({
    id: pipelineId,
    tenant_id: 'tenant',
    canvas_category: 'dataflow_canvas',
    dsl: graph(sheet),
  }) as unknown as AgentFlow

describe('table pipeline resolution', () => {
  it('recognizes explicit structured mode or a direct TableChunker and applies whole saved families', () => {
    const html = { output_format: 'html' }
    expect(pipelineTableUpload(graph(html))).toEqual({ kind: 'none' })
    expect(pipelineTableUpload(graph({ output_format: 'json' }))).toEqual({
      kind: 'none',
    })
    expect(pipelineTableUpload(graph(html, 'TableChunker')).kind).toBe(
      'pipeline',
    )
    expect(
      pipelineTableUpload(graph({ ...structured, column_mode: 'manual' })).kind,
    ).toBe('pipeline')
    expect(
      pipelineTableUpload(graph(structured), {
        'Parser:p': { spreadsheet: html },
      }),
    ).toEqual({ kind: 'none' })
    const target = pipelineTableUpload(
      { dsl: graph(html) },
      {
        'Parser:p': {
          spreadsheet: { ...structured, suffix: ['xlsx', 'xls', 'tsv', 'pdf'] },
        },
      },
    )
    expect(isTableFile(tsv(), target)).toBe(true)
    expect(isTableFile(new File([''], 's.XLSX'), target)).toBe(true)
    expect(isTableFile(new File([''], 's.xls'), target)).toBe(false)
    expect(isTableFile(new File([''], 's.csv'), target)).toBe(false)
    expect(isTableFile(new File([''], 's.pdf'), target)).toBe(false)
    expect(isTableFile(new File([''], 's.xls'), { kind: 'builtin' })).toBe(true)
    expect(isTableFile(tsv(), { kind: 'builtin' })).toBe(false)
  })
  it('resolves an imported parser by component name and applies its own overrides', () => {
    const source = graph(structured)
    const dsl = { components: { custom: source.components['Parser:p'] } }
    expect(pipelineTableUpload(dsl).kind).toBe('pipeline')
    expect(
      pipelineTableUpload(dsl, {
        custom: { spreadsheet: { ...structured, suffix: [] } },
      }),
    ).toEqual({ kind: 'none' })
  })
  it('disables ambiguous parsers and HTML fan-out without restricting structured JSON', () => {
    const html = graph({ output_format: 'html' }, 'TableChunker')
    html.components['Parser:p'].downstream.push('unused')
    expect(pipelineTableUpload(html)).toEqual({ kind: 'none' })
    const explicit = graph(structured)
    explicit.components['Parser:p'].downstream.push('unused')
    expect(pipelineTableUpload(explicit).kind).toBe('pipeline')
    const ambiguous = {
      components: {
        ...explicit.components,
        'Parser:q': explicit.components['Parser:p'],
      },
    }
    expect(pipelineTableUpload(ambiguous)).toEqual({ kind: 'none' })
  })
  it.each(['tcadp', ' TCADP_Parser ', ' TCADP PARSER '])(
    'excludes %s even when linked to a TableChunker',
    (parse_method) => {
      expect(
        pipelineTableUpload(
          graph({ ...structured, parse_method }, 'TableChunker'),
        ),
      ).toEqual({ kind: 'none' })
    },
  )
})

type Props = Parameters<typeof DocumentPageModals>[0]
function Harness({ base }: { base: KnowledgeBase }) {
  const selectedDocuments: Props['listState']['selectedDocuments'] = []
  const listState = { selectedDocuments } as Props['listState']
  const pageModals = useDocumentPageModals({
    datasetId: base.id,
    currentKnowledgeBase: base,
    listState,
    actions: {} as Parameters<typeof useDocumentPageModals>[0]['actions'],
  })
  const upload = useDocumentUpload(base.id, base, pageModals.setUploadModalOpen)
  return (
    <>
      <button onClick={upload.openUpload} data-ready={upload.table.kind}>
        Open
      </button>
      <DocumentPageModals
        kbId={base.id}
        currentKnowledgeBase={base}
        listState={listState}
        pageModals={pageModals}
        upload={upload}
        generate={{ deleteConfirmOpen: false } as Props['generate']}
        navigate={vi.fn()}
        isRenaming={false}
      />
    </>
  )
}

describe('upload entry points with a bound pipeline', () => {
  let root: Root
  let client: QueryClient
  let stop: () => void
  beforeEach(async () => {
    await setProductLanguage('en-US')
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    )
    vi.spyOn(knowledgeAPI.document, 'uploadFile').mockReturnValue(
      new Promise(() => {}),
    )
    vi.spyOn(agentAPI, 'fetchAgent').mockResolvedValue(detail())
    stop = watchUploads('kb')
    client = new QueryClient()
    const container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
  })

  afterEach(async () => {
    await act(async () => root.unmount())
    clearUploads()
    stop()
    client.clear()
    document.body.innerHTML = ''
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  async function render(parser = 'naive', pipeline = pipelineId) {
    const base = {
      id: 'kb',
      tenant_id: 'tenant',
      parser_id: parser,
      pipeline_id: pipeline,
    } as KnowledgeBase
    await act(async () =>
      root.render(
        <QueryClientProvider client={client}>
          <MemoryRouter>
            <Harness base={base} />
          </MemoryRouter>
        </QueryClientProvider>,
      ),
    )
  }
  async function settle(check: () => void) {
    await vi.waitFor(
      async () => {
        await act(async () => {
          await new Promise((resolve) => setTimeout(resolve, 10))
        })
        check()
      },
      { timeout: 4000 },
    )
  }
  async function drop(...files: File[]) {
    const event = new Event('drop', { bubbles: true, cancelable: true })
    Object.defineProperty(event, 'dataTransfer', {
      value: { types: ['Files'], files, items: [] },
    })
    await act(async () => {
      document.dispatchEvent(event)
    })
    expect(event.defaultPrevented).toBe(true)
  }
  const button = (text: string) =>
    [...document.body.querySelectorAll('button')].find(
      (item) => item.textContent?.trim() === text,
    )!
  const upload = () =>
    button(i18n.t('knowledge.documents.upload.uploadCount', { count: 1 }))

  it('holds a TSV dropped on a naive dataset for lookup and passes it to the real dialog', async () => {
    let resolve!: (data: AgentFlow) => void
    vi.mocked(agentAPI.fetchAgent).mockReturnValueOnce(
      new Promise((done) => {
        resolve = done
      }),
    )
    await render()
    const file = tsv()
    await drop(file)
    await settle(() => expect(upload()?.disabled).toBe(true))
    expect(knowledgeAPI.document.uploadFile).not.toHaveBeenCalled()
    await act(async () => resolve(detail()))
    await settle(() =>
      expect(document.querySelector('fieldset legend')?.textContent).toBe(
        'rows.tsv',
      ),
    )
    await act(async () => upload().click())
    expect(knowledgeAPI.document.uploadFile).toHaveBeenCalledWith(
      'kb',
      file,
      expect.objectContaining({ parser_config: undefined }),
    )
  })

  it('discards the previous selection when the binding changes', async () => {
    await render()
    await settle(() =>
      expect(document.querySelector('[data-ready="pipeline"]')).not.toBeNull(),
    )
    await drop(tsv())
    await settle(() =>
      expect(document.querySelector('fieldset legend')?.textContent).toBe(
        'rows.tsv',
      ),
    )
    await render('table', '')
    await settle(() => expect(document.querySelector('fieldset')).toBeNull())
    expect(document.body.textContent).not.toContain('rows.tsv')
    expect(knowledgeAPI.document.uploadFile).not.toHaveBeenCalled()
  })
  it('does not dispatch a provisional TSV if the loaded graph excludes it', async () => {
    let resolve!: (data: AgentFlow) => void
    vi.mocked(agentAPI.fetchAgent).mockReturnValueOnce(
      new Promise((done) => {
        resolve = done
      }),
    )
    await render()
    await drop(tsv())
    await settle(() => expect(upload()?.disabled).toBe(true))
    await act(async () => resolve(detail({ ...structured, suffix: ['xlsx'] })))
    await settle(() =>
      expect(document.querySelector('[role="alert"]')?.textContent).toContain(
        'rows.tsv',
      ),
    )
    expect(document.querySelector('fieldset')).toBeNull()
    expect(knowledgeAPI.document.uploadFile).not.toHaveBeenCalled()
  })

  it('sends CSV immediately on non-table graphs even when parser_id is table', async () => {
    vi.mocked(agentAPI.fetchAgent).mockResolvedValueOnce(
      detail({ output_format: 'html' }),
    )
    await render('table')
    await settle(() =>
      expect(document.querySelector('[data-ready="none"]')).not.toBeNull(),
    )
    const file = new File(['a,b'], 'plain.csv')
    await drop(file, tsv())
    expect(knowledgeAPI.document.uploadFile).toHaveBeenCalledWith(
      'kb',
      file,
      expect.objectContaining({ parser_config: undefined }),
    )
    expect(uploadStore.getState().rejected).toMatchObject([
      { name: 'rows.tsv', reason: 'type' },
    ])
    expect(document.querySelector('fieldset')).toBeNull()
  })

  it('rejects foreign canvas data, allows ordinary files and retries in the same dialog', async () => {
    vi.mocked(agentAPI.fetchAgent).mockResolvedValueOnce({
      ...detail(),
      tenant_id: 'foreign',
    })
    await render()
    await settle(() =>
      expect(document.querySelector('[data-ready="error"]')).not.toBeNull(),
    )
    const ordinary = new File(['text'], 'note.md')
    await drop(ordinary)
    expect(knowledgeAPI.document.uploadFile).toHaveBeenCalledWith(
      'kb',
      ordinary,
      expect.objectContaining({ parser_config: undefined }),
    )
    await drop(tsv())
    await settle(() =>
      expect(button(i18n.t('knowledge.common.retry'))).toBeDefined(),
    )
    expect(document.querySelector('fieldset')).toBeNull()
    expect(upload().disabled).toBe(true)
    await act(async () => button(i18n.t('knowledge.common.retry')).click())
    await settle(() =>
      expect(document.querySelector('fieldset legend')?.textContent).toBe(
        'rows.tsv',
      ),
    )
    expect(agentAPI.fetchAgent).toHaveBeenCalledTimes(2)
    expect(upload().disabled).toBe(false)
  })

  it('keeps built-in table CSV available without fetching a graph', async () => {
    await render('table', '')
    await drop(new File(['code\n1'], 'builtin.csv'))
    await settle(() =>
      expect(document.querySelector('fieldset legend')?.textContent).toBe(
        'builtin.csv',
      ),
    )
    expect(agentAPI.fetchAgent).not.toHaveBeenCalled()
    expect(knowledgeAPI.document.uploadFile).not.toHaveBeenCalled()
  })
})
