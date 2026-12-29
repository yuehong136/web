import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import {
  assignedGroups,
  useDocumentCompilation,
} from '@/hooks/use-knowledge-compilation'
import { requireParserDocument } from '@/api/knowledge-document-parser'

it('reads compilation groups only from the direct parser configuration', () => {
  const ext = { compilation_template_group_id: 'retired' }
  expect(assignedGroups({ ext })).toEqual([])
  expect(
    assignedGroups({ ext, compilation_template_group_id: ['current'] }),
  ).toEqual(['current'])
})
const source = {
  id: 'doc',
  dataset_id: 'kb',
  name: 'report.txt',
  type: 'doc',
  size: 128,
  chunk_method: 'naive',
  pipeline_id: 'a'.repeat(32),
  parser_config: {
    compilation_template_group_id: 'old',
    Parser: { pdf: { output_format: 'json' } },
    future: null,
  },
  status: '1',
  run: 'DONE',
  chunk_count: 12,
  token_count: 120,
  progress: 1,
  update_time: 1,
}

it('saves only the new selection, supports clearing, and refuses stale or running documents', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const client = new QueryClient()
  const document = requireParserDocument(source, 'kb', 'doc')
  const updates: unknown[] = []
  let current = source
  const response = vi
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async (url, init) => {
      const target = new URL(String(url))
      if (init?.method === 'PATCH') {
        expect(target.pathname).toBe('/api/v1/datasets/kb/documents/doc')
        const patch = JSON.parse(String(init.body))
        updates.push(patch)
        return Response.json({
          code: 0,
          message: 'success',
          data: {
            ...source,
            parser_config: { ...source.parser_config, ...patch.parser_config },
          },
        })
      }
      expect(target.searchParams.get('id')).toBe('doc')
      return Response.json({ code: 0, data: { docs: [current] } })
    })
  let save!: (ids: string[]) => Promise<unknown>
  function Editor() {
    const { mutate } = useDocumentCompilation('kb', document)
    save = mutate.mutateAsync
    return null
  }
  const root = createRoot(window.document.createElement('div'))
  try {
    await act(async () =>
      root.render(
        <QueryClientProvider client={client}>
          <Editor />
        </QueryClientProvider>,
      ),
    )
    await act(async () => {
      await save(['new'])
      await save([])
    })
    current = { ...source, run: 'RUNNING' }
    await act(async () => {
      await expect(save(['new'])).rejects.toMatchObject({
        code: 'DOCUMENT_CHANGED',
      })
    })
    current = {
      ...source,
      parser_config: {
        ...source.parser_config,
        compilation_template_group_id: 'other',
      },
    }
    await act(async () => {
      await expect(save([])).rejects.toMatchObject({ code: 'DOCUMENT_CHANGED' })
    })
    expect(updates).toEqual([
      { parser_config: { compilation_template_group_id: ['new'] } },
      { parser_config: { compilation_template_group_id: [] } },
    ])
  } finally {
    await act(async () => root.unmount())
    client.clear()
    response.mockRestore()
    vi.unstubAllGlobals()
  }
})
