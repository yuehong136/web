import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { APIError } from '@/api/client'
import { knowledgeAPI } from '@/api/knowledge'
import type { DocumentPreviewProps } from '@/components/knowledge/document-preview'
import { setProductLanguage } from '@/locales/i18n'
import DocumentPreviewPage from '..'

const preview = vi.hoisted(() => ({
  props: [] as DocumentPreviewProps[],
  resource: { kind: 'idle', fileType: 'unknown' } as object,
}))
vi.mock('@/components/knowledge/document-preview', async () => ({
  ...(await vi.importActual<object>(
    '@/components/knowledge/document-preview/components/passage-controls',
  )),
  DocumentPreview: (props: DocumentPreviewProps) => {
    preview.props.push(props)
    return <div data-preview />
  },
}))
vi.mock('@/hooks/use-preview-resource', () => ({
  usePreviewResource: () => preview.resource,
}))

type Chunks = Awaited<ReturnType<typeof knowledgeAPI.document.listChunks>>
const chunks = (...ids: string[]) =>
  ({
    total: ids.length,
    chunks: ids.map((id) => ({
      chunk_id: id,
      content_with_weight: `Passage of ${id}`,
      positions: [[3, 60, 500, 100, 115]],
    })),
  }) as unknown as Chunks

let root: Root
let host: HTMLDivElement
const listChunks = vi.spyOn(knowledgeAPI.document, 'listChunks')

async function open(query: string) {
  const client = new QueryClient({
    defaultOptions: { queries: { retryDelay: 0 } },
  })
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={[`/document/d1/preview?${query}`]}>
          <Routes>
            <Route
              path="/document/:docId/preview"
              element={<DocumentPreviewPage />}
            />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  )
  await act(() => new Promise((resolve) => setTimeout(resolve, 20)))
}
/** Under load a request and its retry outlast the pause in open(). */
const settled = (check: () => void) =>
  vi.waitFor(async () => {
    await act(() => new Promise((resolve) => setTimeout(resolve, 5)))
    check()
  })
const location = () => preview.props[preview.props.length - 1].location
const notice = () =>
  host.querySelector<HTMLElement>('[data-passage-notice]')?.textContent

beforeEach(async () => {
  await setProductLanguage('zh-CN')
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  preview.props = []
  preview.resource = { kind: 'idle', fileType: 'unknown' }
  listChunks.mockReset()
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.unstubAllGlobals()
})

it('opens at the chunk the address names', async () => {
  listChunks.mockResolvedValue(chunks('c1'))
  await open('name=a.pdf&chunk=c1&dataset=kb-1')
  expect(listChunks).toHaveBeenCalledWith({
    kb_id: 'kb-1',
    doc_id: 'd1',
    id: 'c1',
  })
  expect(location()).toMatchObject({
    key: 'c1',
    text: 'Passage of c1',
    rects: [{ page: 3 }],
  })
  expect(notice()).toBeUndefined()
})

it.each([
  ['refused', () => listChunks.mockRejectedValue(new Error('No access'))],
  ['gone', () => listChunks.mockResolvedValue(chunks())],
  ['another one', () => listChunks.mockResolvedValue(chunks('c9'))],
])('shows the document and says so when the chunk is %s', async (_, given) => {
  given()
  await open('name=a.pdf&chunk=c1&dataset=kb-1')
  // A refused request is retried before the page gives up.
  await settled(() =>
    expect(notice()).toBe(
      '暂时无法读取这段引用，因此没有定位。下面是完整文档。',
    ),
  )
  expect(host.querySelector('[data-preview]')).not.toBeNull()
  expect(location()).toBeUndefined()
  expect(host.textContent).not.toContain('No access')
})

it('speaks of no document below when that one failed too', async () => {
  preview.resource = {
    kind: 'error',
    fileType: 'pdf',
    sourceUrl: '/d1',
    category: 'not-found',
  }
  listChunks.mockResolvedValue(chunks())
  await open('name=a.pdf&chunk=c1&dataset=kb-1')
  expect(host.querySelector('[data-preview]')).not.toBeNull()
  expect(notice()).toBeUndefined()
})

it('takes the answer that there is no such chunk, and asks again only after a failure', async () => {
  listChunks.mockRejectedValue(new APIError(200, '102', 'Chunk not found'))
  await open('name=a.pdf&chunk=c1&dataset=kb-1')
  await settled(() => expect(notice()).toContain('没有定位'))
  expect(listChunks).toHaveBeenCalledTimes(1)

  listChunks.mockReset()
  listChunks.mockRejectedValueOnce(new APIError(0, 'NETWORK_ERROR', 'Offline'))
  listChunks.mockResolvedValue(chunks('c1'))
  await act(async () => root.render(null))
  await open('name=a.pdf&chunk=c1&dataset=kb-1')
  await settled(() => expect(location()?.key).toBe('c1'))
  expect(listChunks).toHaveBeenCalledTimes(2)
})

it('never puts an address part that is no id into a request', async () => {
  for (const query of [
    'chunk=..&dataset=kb-1',
    'chunk=c1&dataset=a/b',
    'chunk=c1',
  ]) {
    await open(query)
    expect(notice()).toContain('没有定位')
  }
  expect(listChunks).not.toHaveBeenCalled()
})

it('reads no chunk for a plain preview', async () => {
  await open('name=a.pdf')
  expect(listChunks).not.toHaveBeenCalled()
  expect(notice()).toBeUndefined()
})
