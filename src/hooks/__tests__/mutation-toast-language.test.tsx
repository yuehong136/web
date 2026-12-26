// @vitest-environment jsdom
import { act, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { I18nextProvider } from 'react-i18next'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { knowledgeAPI } from '@/api/knowledge'
import { mcpAPI } from '@/api/mcp'
import { toast } from '@/lib/toast'
import { createIsolatedLocaleRuntime } from '@/locales/isolated-locale'
import { namespacesForPath } from '@/locales/route-locales'
import { useDeleteMCPServer } from '../use-mcp-request'
import {
  useBatchUpdateMetadata,
  useUpdateDocumentMetadataSettings,
  useUpdateKBMetadataSettings,
} from '../use-metadata'

vi.mock('@/lib/toast', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

async function run(path: string, useCall: () => () => Promise<unknown>) {
  const runtime = createIsolatedLocaleRuntime('en-US')
  await runtime.ensureNamespaces('en-US', namespacesForPath(path))
  let call = async (): Promise<unknown> => undefined
  function Probe(): ReactNode {
    call = useCall()
    return null
  }
  const root = createRoot(document.createElement('div'))
  await act(async () =>
    root.render(
      <I18nextProvider i18n={runtime.instance}>
        <QueryClientProvider client={new QueryClient()}>
          <Probe />
        </QueryClientProvider>
      </I18nextProvider>,
    ),
  )
  await act(async () => void (await call().catch(() => undefined)))
  act(() => root.unmount())
}

beforeEach(() => Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true))
afterEach(() => vi.restoreAllMocks())

it('reports deleted connectors in the language of the page', async () => {
  const remove = vi.spyOn(mcpAPI, 'deleteServers').mockResolvedValue(true)
  const useRemove = () => {
    const { mutateAsync } = useDeleteMCPServer()
    return () => mutateAsync(['a', 'b'])
  }
  await run('/settings/mcp', useRemove)
  expect(toast.success).toHaveBeenLastCalledWith('Deleted 2 servers')
  remove.mockRejectedValue(new Error('offline'))
  await run('/settings/mcp', useRemove)
  expect(toast.error).toHaveBeenLastCalledWith('Deleting 2 servers failed')
})

it('reports saved metadata in the language of the page', async () => {
  const path = '/knowledge/kb-1/documents'
  const { metadata } = knowledgeAPI
  const batch = vi
    .spyOn(metadata, 'batchUpdate')
    .mockResolvedValue({ updated: 3 } as never)
  vi.spyOn(metadata, 'updateKBSettings').mockResolvedValue({} as never)
  vi.spyOn(metadata, 'updateDocumentSettings').mockResolvedValue({} as never)
  const useBatch = () => {
    const { mutateAsync } = useBatchUpdateMetadata()
    return () => mutateAsync({} as never)
  }
  await run(path, useBatch)
  expect(toast.success).toHaveBeenLastCalledWith('Updated 3 documents')
  await run(path, () => {
    const { mutateAsync } = useUpdateKBMetadataSettings()
    return () => mutateAsync({ kb_id: 'kb-1' } as never)
  })
  expect(toast.success).toHaveBeenLastCalledWith('Saved')
  await run(path, () => {
    const { mutateAsync } = useUpdateDocumentMetadataSettings()
    return () => mutateAsync({} as never)
  })
  expect(toast.success).toHaveBeenCalledTimes(3)
  expect(toast.success).toHaveBeenLastCalledWith('Saved')
  batch.mockRejectedValue(new Error('offline'))
  await run(path, useBatch)
  expect(toast.error).toHaveBeenLastCalledWith(
    'Failed to save metadata. Try again.',
  )
})
