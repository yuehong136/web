import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { setProductLanguage } from '@/locales/i18n'
import { DocumentChunksWorkspace } from '../components/document-chunks-shell'
import type { ChunkListDocument } from '../types'

// pdf.js 渲染器不在 jsdom 加载；这里只看取原文失败后的说明
vi.mock(
  '@/components/knowledge/document-preview/components/pdf-preview',
  () => ({
    PdfPreview: () => null,
  }),
)

let root: Root
let container: HTMLDivElement

const settle = async (done: () => boolean) => {
  for (let attempt = 0; attempt < 50 && !done(); attempt += 1) {
    await act(() => new Promise((resolve) => setTimeout(resolve, 10)))
  }
}

beforeEach(async () => {
  await setProductLanguage('zh-CN')
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  // 不回调宽度：工作区按窄屏处理，原文在侧边面板里打开
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  )
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

it.each<[string, () => Promise<Response>, string]>([
  [
    'a deleted document',
    async () =>
      new Response(
        JSON.stringify({
          code: 102,
          message: 'document not found',
          data: null,
        }),
        { status: 404, headers: { 'content-type': 'application/json' } },
      ),
    '文档不存在或已被删除。',
  ],
  [
    'a network failure',
    () => Promise.reject(new TypeError('Failed to fetch')),
    '暂时无法读取原文。可以重试，或关闭预览继续审阅切片。',
  ],
])('explains %s in the source pane', async (_, respond, description) => {
  vi.stubGlobal('fetch', vi.fn(respond))

  await act(async () =>
    root.render(
      <DocumentChunksWorkspace
        previewOpen
        onClosePreview={() => undefined}
        docId="doc-1"
        docInfo={{ name: 'report.pdf', type: 'pdf' } as ChunkListDocument}
        selectedChunk={null}
      >
        <p>chunks</p>
      </DocumentChunksWorkspace>,
    ),
  )
  const text = () => document.body.textContent ?? ''
  await settle(() => text().includes(description))

  expect(text()).toContain('加载失败')
  expect(text()).toContain(description)
  expect(text()).not.toContain('document not found')
  expect(text()).not.toContain('Failed to fetch')
  const retry = [...document.querySelectorAll('button')].find(
    (button) => button.textContent === '重试',
  )
  expect(retry).toBeDefined()
})

it('explains a disabled document without fetching its protected source or reporting deletion', async () => {
  const request = vi.fn()
  vi.stubGlobal('fetch', request)
  await act(async () =>
    root.render(
      <DocumentChunksWorkspace
        previewOpen
        onClosePreview={() => undefined}
        docId="doc-1"
        docInfo={
          { name: 'report.pdf', type: 'pdf', status: '0' } as ChunkListDocument
        }
        selectedChunk={null}
      >
        <p>chunks</p>
      </DocumentChunksWorkspace>,
    ),
  )
  expect(document.body.textContent).toContain('文档已停用，暂时无法预览原文。')
  expect(document.body.textContent).not.toContain('文档不存在或已被删除。')
  expect(request).not.toHaveBeenCalled()
})

it('shows the open tab again once the panel has its width', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.reject(new TypeError('offline'))),
  )
  const resized: (() => void)[] = []
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(private report: () => void) {}
      observe(element: Element) {
        if (element.getAttribute('role') === 'tablist')
          resized.push(() => this.report())
      }
      unobserve() {}
      disconnect() {}
    },
  )
  const shown: (string | null)[] = []
  const scrollIntoView = Element.prototype.scrollIntoView
  Element.prototype.scrollIntoView = function () {
    shown.push(this.textContent)
  }
  try {
    await act(async () =>
      root.render(
        <DocumentChunksWorkspace
          previewOpen
          onClosePreview={() => undefined}
          docId="doc-1"
          docInfo={{ name: 'report.pdf', type: 'pdf' } as ChunkListDocument}
          selectedChunk={null}
          infoPanel={<p>info</p>}
        >
          <p>chunks</p>
        </DocumentChunksWorkspace>,
      ),
    )
    shown.length = 0
    act(() => resized.forEach((report) => report()))
    expect(shown).toEqual(['原文定位'])
  } finally {
    Element.prototype.scrollIntoView = scrollIntoView
  }
})
