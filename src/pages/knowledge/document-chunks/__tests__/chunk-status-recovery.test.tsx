import { act, useLayoutEffect } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { knowledgeAPI } from '@/api/knowledge'
import { useDocumentChunksController } from '../hooks/use-document-chunks-controller'

let root: Root
let client: QueryClient
let controller: ReturnType<typeof useDocumentChunksController>
let status: number[]
let documentStatus: string

function Harness() {
  const value = useDocumentChunksController()
  useLayoutEffect(() => {
    controller = value
  })
  return null
}

function response(id?: string, keywords?: string) {
  const chunks = ['a', 'b']
    .map((chunk_id, i) => ({
      chunk_id,
      doc_id: 'doc',
      docnm_kwd: 'Document',
      img_id: '',
      positions: [],
      available_int: status[i],
      content_with_weight: keywords
        ? '<em>match</em>'
        : 'original match in full',
      question_kwd: [],
      important_kwd: [],
    }))
    .filter((row) => !id || row.chunk_id === id)
  return {
    doc: {
      id: 'doc',
      kb_id: 'kb',
      name: 'Document',
      thumbnail: '',
      parser_id: 'naive',
      parser_config: {},
      source_type: '',
      type: 'doc',
      created_by: 'owner',
      location: '',
      size: 100,
      auth: {},
      token_num: 10,
      chunk_num: 2,
      progress: 1,
      progress_msg: '',
      process_begin_at: '',
      process_duration: 1,
      meta_fields: {},
      suffix: 'txt',
      run: '3',
      status: documentStatus,
      create_date: '',
      update_date: '',
      create_time: 1,
      update_time: 1,
    },
    total: chunks.length,
    chunks,
  } satisfies Awaited<ReturnType<typeof knowledgeAPI.document.listChunks>>
}

async function waitUntil(check: () => void) {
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
beforeEach(async () => {
  documentStatus = '1'
  status = [1, 1]
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  vi.spyOn(knowledgeAPI.document, 'listChunks').mockImplementation(
    async ({ id, keywords }) => response(id, keywords),
  )
  root = createRoot(document.createElement('div'))
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/knowledge/kb/documents/doc/chunks']}>
          <Routes>
            <Route
              path="/knowledge/:id/documents/:docId/chunks"
              element={<Harness />}
            />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  )
  await waitUntil(() => expect(controller.list.chunks).toHaveLength(2))
})
afterEach(async () => {
  await act(async () => root.unmount())
  client.clear()
  vi.restoreAllMocks()
})

it('keeps only failed rows selected, refreshes the inspector and retries explicit zero once', async () => {
  const patch = vi
    .spyOn(knowledgeAPI.document, 'switchChunks')
    .mockImplementationOnce(async () => {
      status[0] = 0
      throw new Error('interrupted after first row')
    })
    .mockImplementationOnce(async () => {
      status[1] = 0
      return true
    })
  await act(async () => {
    controller.handleSelectChunk(controller.list.chunks[0])
    controller.handleSelectAll(true)
  })
  await act(async () => controller.handleBulkDisable())
  await waitUntil(() =>
    expect(controller.editForm.selectedChunk?.available_int).toBe(0),
  )
  expect(controller.selection.selectedChunkIds).toEqual(['b'])
  expect(patch).toHaveBeenCalledTimes(1)
  await act(async () => controller.handleBulkDisable())
  expect(patch).toHaveBeenLastCalledWith({
    kb_id: 'kb',
    doc_id: 'doc',
    chunk_ids: ['b'],
    available_int: 0,
  })
  expect(controller.selection.selectedCount).toBe(0)
})

it('does not infer success from the old page if the readback fails', async () => {
  vi.spyOn(knowledgeAPI.document, 'switchChunks').mockRejectedValue(
    new Error('offline'),
  )
  vi.mocked(knowledgeAPI.document.listChunks).mockRejectedValueOnce(
    new Error('offline'),
  )
  await act(async () => controller.handleSelectAll(true))
  await act(async () => controller.handleBulkEnable())
  await waitUntil(() => expect(controller.list.error).toBeTruthy())
  expect(controller.selection.selectedChunkIds).toEqual(['a', 'b'])
})

it('reads the source instead of editing search highlights, and discards a late editor response', async () => {
  await act(async () => controller.list.setSearchKeyword('match'))
  await waitUntil(() =>
    expect(controller.list.chunks[0].content_with_weight).toContain('<em>'),
  )
  await act(async () => controller.handleStartEdit(controller.list.chunks[0]))
  expect(controller.editForm.editingChunkContent).toBe('original match in full')
  await act(async () => controller.editForm.reset())
  const delayed = Promise.withResolvers<ReturnType<typeof response>>()
  vi.mocked(knowledgeAPI.document.listChunks).mockReturnValueOnce(
    delayed.promise,
  )
  let operation: Promise<boolean> | undefined
  await act(async () => {
    operation = controller.handleStartEdit(controller.list.chunks[1])
  })
  await act(async () => controller.list.setSearchKeyword('other'))
  await act(async () => {
    delayed.resolve(response('b'))
    await operation
  })
  expect(controller.editForm.isEditMode).toBe(false)
})

it('blocks enabling under a disabled parent, preserves editing and disabling, and recovers on a fresh read', async () => {
  const patch = vi
    .spyOn(knowledgeAPI.document, 'switchChunks')
    .mockResolvedValue(true)
  documentStatus = '0'
  status = [0, 0]
  await act(async () => {
    await controller.list.refetchChunkList()
  })
  await waitUntil(() => expect(controller.list.documentDisabled).toBe(true))
  await act(async () => controller.handleSelectAll(true))
  await act(async () => {
    await controller.handleToggleChunkStatus(controller.list.chunks[0])
    await controller.handleBulkEnable()
  })
  expect(patch).not.toHaveBeenCalled()
  expect(controller.selection.selectedCount).toBe(2)
  await act(async () => controller.handleStartEdit(controller.list.chunks[0]))
  expect(controller.editForm.isEditMode).toBe(true)
  await act(async () => controller.editForm.reset())
  await act(async () => controller.handleBulkDisable())
  expect(patch).toHaveBeenLastCalledWith(
    expect.objectContaining({ available_int: 0 }),
  )
  documentStatus = '1'
  await act(async () => {
    await controller.list.refetchChunkList()
  })
  await waitUntil(() => expect(controller.list.documentDisabled).toBe(false))
  await act(async () =>
    controller.handleToggleChunkStatus(controller.list.chunks[0]),
  )
  expect(patch).toHaveBeenLastCalledWith(
    expect.objectContaining({ available_int: 1 }),
  )
})
