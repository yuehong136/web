import { act, useLayoutEffect } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { NaiveConfiguration } from '@/pages/knowledge/settings/configuration/naive'
import { useFormContext } from 'react-hook-form'
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { apiClient, APIError } from '@/api/client'
import { toast } from '@/lib/toast'
import { ManageMetadataModal } from '@/pages/knowledge/metadata/ManageMetadataModal'
import { MetadataManageType } from '@/types/metadata'
import { setProductLanguage } from '@/locales/i18n'
import type { Document } from '@/types/api'
import { useDocumentPageModals } from '../hooks/use-document-page-modals'
import { DocumentPageModals } from '../components/document-page-modals'
import { DocumentSettingsDialogs } from '../load'

vi.mock('@/lib/toast', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}))
// Keep the general parser controls in the real form owner,
// metadata dialogs, page-modal wiring, mutation hooks and domain API.
vi.mock('@/pages/knowledge/settings/ChunkMethodForm', () => ({
  ChunkMethodForm: ({
    onMetadataSettingsClick,
    metadataCount,
  }: {
    onMetadataSettingsClick: () => void
    metadataCount?: number
  }) => {
    const form = useFormContext()
    return (
      <>
        <button
          type="button"
          onClick={() =>
            form.setValue('parser_config.chunk_token_num', 321, {
              shouldDirty: true,
            })
          }
        >
          Change chunk size
        </button>
        <NaiveConfiguration />
        <button type="button" onClick={onMetadataSettingsClick}>
          Metadata settings ({metadataCount})
        </button>
      </>
    )
  },
}))

Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true)
type Props = Parameters<typeof DocumentPageModals>[0]
let root: Root
let container: HTMLDivElement
let client: QueryClient
let modals: ReturnType<typeof useDocumentPageModals>
let stored: Document
let refetch: Props['listState']['refetch']
let puts: Array<Record<string, unknown>>
let patches: Array<Record<string, unknown>>

function snapshot(): Document {
  const result = structuredClone(stored)
  const metadata = result.parser_config?.metadata
  // Match the real document-list read contract, rather than echoing the PUT.
  if (Array.isArray(metadata) && metadata.length) {
    result.parser_config!.metadata = {
      type: 'object',
      additionalProperties: false,
      properties: Object.fromEntries(
        metadata.map(({ key, description, enum: values }) => [
          key,
          {
            description: description ?? '',
            ...(values?.length ? { type: 'string', enum: values } : {}),
          },
        ]),
      ),
    }
  }
  return result
}
function canonicalSnapshot() {
  return {
    ...stored,
    dataset_id: stored.kb_id,
    chunk_method: stored.parser_id,
    chunk_count: stored.chunk_num,
    token_count: stored.token_num,
    run: 'DONE',
  }
}
function Harness() {
  const selectedDocuments: Props['listState']['selectedDocuments'] = []
  const listState = { refetch, selectedDocuments } as Props['listState']
  const pageModals = useDocumentPageModals({
    datasetId: 'kb-1',
    currentKnowledgeBase: null,
    listState,
    actions: {} as Parameters<typeof useDocumentPageModals>[0]['actions'],
  })
  useLayoutEffect(() => {
    modals = pageModals
  }, [pageModals])
  return (
    <>
      <button onClick={() => pageModals.handleShowChunkMethodModal(snapshot())}>
        Open parser
      </button>
      <DocumentPageModals
        kbId="kb-1"
        currentKnowledgeBase={null}
        listState={listState}
        pageModals={pageModals}
        generate={{ deleteConfirmOpen: false } as Props['generate']}
        navigate={vi.fn()}
        isRenaming={false}
      />
    </>
  )
}

async function render() {
  // The Python parser form enables its inputs once runtime discovery settles.
  // Keep metadata edits independent of the discovery query on every mount.
  client.setQueryData(['backend-language'], 'python')
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <Harness />
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  )
}
async function click(text: string) {
  const metadataDialog = [
    ...document.querySelectorAll('dialog, [role="dialog"]'),
  ].find((el) => el.textContent?.includes('Document metadata settings'))
  const scope = text === 'Cancel' ? (metadataDialog ?? document) : document
  const button = [...scope.querySelectorAll('button')].findLast(
    (el) => el.textContent?.trim() === text,
  )
  expect(button, text).toBeDefined()
  await act(async () => button!.click())
}
async function saveTopDialog() {
  const dialogs = [...document.querySelectorAll('dialog, [role="dialog"]')]
  const dialog =
    dialogs.find((el) =>
      el.textContent?.includes('Document metadata settings'),
    ) ?? dialogs.find((el) => el.textContent?.includes('Metadata settings ('))
  expect(dialog).toBeDefined()
  const buttons = [...dialog!.querySelectorAll('button')]
  const save = buttons.find((el) => el.textContent?.trim() === 'Save')
  expect(save).toBeDefined()
  await act(async () => save!.click())
}
async function addAuthor() {
  await click('Add field')
  const input = document.querySelector<HTMLInputElement>(
    'input[placeholder="Letters and underscores only"]',
  )
  expect(input).toBeDefined()
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(input, 'author')
    input!.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await click('Confirm')
}
async function reload() {
  await act(async () => root.unmount())
  client.clear()
  client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  root = createRoot(container)
  await render()
}

// The page fetches these dialogs once it has settled.
beforeAll(() => DocumentSettingsDialogs.preload())
beforeEach(async () => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  await setProductLanguage('en-US')
  stored = {
    id: 'doc-1',
    kb_id: 'kb-1',
    name: 'metadata.txt',
    type: 'doc',
    size: 1,
    pipeline_id: null,
    status: '1',
    run: '3',
    chunk_num: 0,
    token_num: 0,
    progress: 1,
    update_time: 1,
    parser_id: 'naive',
    parser_config: {
      metadata: [],
      built_in_metadata: [{ key: 'source' }],
      enable_metadata: false,
      chunk_token_num: 512,
    },
  } as unknown as Document
  puts = []
  patches = []
  refetch = vi.fn(async () => snapshot())
  vi.spyOn(apiClient, 'put').mockImplementation(async (_endpoint, payload) => {
    const data = payload as { metadata: unknown[] }
    puts.push(structuredClone(data))
    stored.parser_config = {
      ...stored.parser_config,
      metadata: structuredClone(data.metadata),
    }
    return undefined as never
  })
  vi.spyOn(apiClient, 'patch').mockImplementation(
    async (_endpoint, payload) => {
      const data = payload as { parser_config: Record<string, unknown> }
      patches.push(structuredClone(data))
      stored.parser_config = {
        ...stored.parser_config,
        ...structuredClone(data.parser_config),
      }
      return {
        retcode: 0,
        retmsg: 'success',
        data: canonicalSnapshot(),
      } as never
    },
  )
  vi.spyOn(apiClient, 'get').mockImplementation(
    async () =>
      ({
        retcode: 0,
        retmsg: 'success',
        data: { docs: [canonicalSnapshot()] },
      }) as never,
  )
  container = document.createElement('div')
  document.body.append(container)
  client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  root = createRoot(container)
  await render()
})
afterEach(async () => {
  await act(async () => root.unmount())
  client.clear()
  container.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('retains saved metadata when reopening, saving the outer draft and remounting with server data', async () => {
  await click('Open parser')
  await click('Change chunk size')
  await click('Metadata settings (0)')
  await addAuthor()
  await saveTopDialog()
  expect(puts).toEqual([
    {
      metadata: [
        { key: 'author', type: 'string', description: '', enum: undefined },
      ],
    },
  ])
  expect(refetch).toHaveBeenCalled()
  await click('Metadata settings (1)')
  expect(document.body.textContent).toContain('author')
  await click('Cancel')
  await saveTopDialog()
  expect(patches[0].parser_config).toMatchObject({
    metadata: [{ key: 'author' }],
    chunk_token_num: 321,
  })
  expect(patches[0].parser_config).not.toHaveProperty('built_in_metadata')
  expect(patches[0].parser_config).not.toHaveProperty('enable_metadata')
  expect(stored.parser_config?.built_in_metadata).toEqual([{ key: 'source' }])
  expect(stored.parser_config?.enable_metadata).toBe(false)
  expect(JSON.stringify(patches)).not.toContain('restrictDefinedValues')
  await reload()
  await click('Open parser')
  await click('Metadata settings (1)')
  expect(document.body.textContent).toContain('author')
})

it('distinguishes an absent save result from an explicit empty array and resets for a new document session', async () => {
  stored.parser_config!.metadata = [{ key: 'author' }]
  await click('Open parser')
  await act(async () => modals.handleSingleFileMetadataSaved())
  await click('Metadata settings (1)')
  expect(document.body.textContent).toContain('author')
  await click('Cancel')
  await act(async () => modals.handleSingleFileMetadataSaved([]))
  await click('Metadata settings (0)')
  expect(document.body.textContent).not.toContain('author')
  await saveTopDialog()
  expect(puts).toEqual([{ metadata: [] }])
  await saveTopDialog()
  expect(stored.parser_config!.metadata).toEqual([])
  expect(stored.parser_config!.built_in_metadata).toEqual([{ key: 'source' }])
  await reload()
  await click('Open parser')
  await click('Metadata settings (0)')
  expect(document.body.textContent).not.toContain('author')
  await click('Cancel')
  await act(async () =>
    modals.handleShowChunkMethodModal({
      ...snapshot(),
      id: 'doc-2',
      parser_config: { metadata: [{ key: 'category' }] },
    }),
  )
  await click('Metadata settings (1)')
  expect(document.body.textContent).toContain('category')
})

it('keeps the metadata draft open on a business failure and does not update the outer form', async () => {
  vi.mocked(apiClient.put).mockRejectedValue(new APIError(200, '109', 'Denied'))
  await click('Open parser')
  await click('Metadata settings (0)')
  await addAuthor()
  await saveTopDialog()
  expect(modals.singleFileMetadataModalOpen).toBe(true)
  expect(document.body.textContent).toContain('author')
  expect(modals.savedMetadataSettings).toBeUndefined()
  expect(refetch).not.toHaveBeenCalled()
  expect(stored.parser_config!.metadata).toEqual([])
  await click('Cancel')
  await click('Metadata settings (0)')
  expect(document.body.textContent).not.toContain('author')
})

const numericSchema = (value: string | number) => ({
  type: 'object',
  properties: {
    scores: { type: 'array', items: { type: 'number', enum: [value, 2] } },
  },
})
async function numericDialog(value: string | number) {
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <ManageMetadataModal
          open
          onClose={vi.fn()}
          kbId="kb-1"
          documentId="doc-1"
          mode={MetadataManageType.SINGLE_FILE_SETTING}
          initialConfig={numericSchema(value)}
        />
      </QueryClientProvider>,
    ),
  )
}

it('rejects invalid numeric list values at the actual save boundary without HTTP or closing the draft', async () => {
  for (const value of ['abc', '', ' ', 'Infinity', NaN]) {
    vi.mocked(toast.error).mockClear()
    await numericDialog(value)
    await saveTopDialog()
    expect(puts).toEqual([])
    expect(toast.error).toHaveBeenCalledWith('Enter finite numeric values.')
    expect(document.body.textContent).toContain('scores')
  }
})

it('shows numeric list editor errors, retains the draft, and accepts zero after recovery', async () => {
  await numericDialog(1)
  const row = [...document.querySelectorAll('div.group')].find((el) =>
    el.textContent?.includes('scores'),
  )!
  await act(async () => row.querySelector('button')!.click())
  const input = document.querySelector<HTMLInputElement>(
    'input[placeholder="Enter value..."]',
  )!
  const change = async (value: string) =>
    act(async () => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value',
      )!.set!.call(input, value)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
  for (const value of ['abc', ' ', 'Infinity', '1e309']) {
    await change(value)
    await click('Confirm')
    expect(document.body.textContent).toContain('Enter finite numeric values.')
    expect(puts).toEqual([])
  }
  await change('0')
  await click('Confirm')
  await saveTopDialog()
  expect(puts[0]).toEqual({
    metadata: {
      type: 'object',
      properties: {
        scores: {
          type: 'array',
          description: '',
          items: { type: 'number', enum: [0, 2] },
        },
      },
    },
  })
})

it('retains a confirmed edit across a rejected save and retries only the chosen document and original value', async () => {
  const summary = {
    summary: {
      author: {
        type: 'string',
        values: [
          ['one', 1],
          ['two', 1],
          ['three', 1],
          ['four', 1],
        ],
      },
    },
  }
  vi.mocked(apiClient.get).mockResolvedValue(summary)
  const batch = vi.mocked(apiClient.patch)
  batch
    .mockRejectedValueOnce(new APIError(200, '109', 'Denied'))
    .mockResolvedValue({ updated: 1, matched_docs: 1 })
  const close = vi.fn()
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <ManageMetadataModal
          open
          onClose={close}
          kbId="kb-1"
          documentId="doc-1"
          mode={MetadataManageType.UPDATE_SINGLE}
        />
      </QueryClientProvider>,
    ),
  )
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 10))
  })
  const row = [...document.querySelectorAll('div.group')].find((el) =>
    el.textContent?.includes('author'),
  )!
  expect(row.textContent).not.toContain('four')
  await act(async () =>
    row.querySelector<HTMLButtonElement>('[aria-expanded="false"]')!.click(),
  )
  expect(row.textContent).toContain('four')
  await act(async () =>
    row
      .querySelector<HTMLButtonElement>('button:has(svg.lucide-settings)')!
      .click(),
  )
  const values = document.querySelectorAll<HTMLInputElement>(
    'input[placeholder="Enter value..."]',
  )
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(values[3], 'FOUR')
    values[3]!.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await click('Confirm')
  await click('Save')
  expect(close).not.toHaveBeenCalled()
  expect(row.textContent).toContain('FOUR')
  await click('Save')
  expect(close).toHaveBeenCalledOnce()
  const expected = {
    selector: { document_ids: ['doc-1'] },
    updates: [{ key: 'author', match: 'four', value: 'FOUR' }],
    deletes: [],
  }
  expect(batch.mock.calls.map((call) => call.slice(0, 2))).toEqual(
    Array(2).fill(['/v1/datasets/kb-1/documents/metadatas', expected]),
  )
})

it('saves built-in fields through the outer parser draft and preserves other metadata', async () => {
  await click('Open parser')
  const byLabel = (name: string) =>
    [...document.querySelectorAll('label')].find(
      (item) => item.textContent?.trim() === name,
    )!
  expect(byLabel('Parsing time')).toBeUndefined()
  await act(async () => byLabel('Auto metadata').click())
  await act(async () => byLabel('File name').click())
  await act(async () => byLabel('Parsing time').click())
  await saveTopDialog()
  expect(puts).toEqual([])
  expect(patches[0].parser_config).toEqual({
    enable_metadata: true,
    built_in_metadata: [
      { key: 'source' },
      { key: 'file_name', type: 'string' },
      { key: 'update_time', type: 'time' },
    ],
  })
  await reload()
  await click('Open parser')
  expect(
    byLabel('Parsing time')
      .querySelector('[role="checkbox"]')
      ?.getAttribute('aria-checked'),
  ).toBe('true')
  await act(async () => byLabel('Parsing time').click())
  await saveTopDialog()
  expect(patches[1].parser_config).toEqual({
    built_in_metadata: [
      { key: 'source' },
      { key: 'file_name', type: 'string' },
    ],
  })
})
