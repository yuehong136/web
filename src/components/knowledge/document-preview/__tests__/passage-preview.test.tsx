import { act, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createSourceLocation } from '@/lib/knowledge/source-location'
import { setProductLanguage } from '@/locales/i18n'
import type { OnLocate } from '../types'
import { CsvPreview } from '../components/csv-preview'
import { DocxPreview } from '../components/docx-preview'
import { ExcelPreview } from '../components/excel-preview'
import { guardFocus } from '../components/excel-focus'
import { PptPreview } from '../components/ppt-preview'
import { MdPreview, TxtPreview } from '../components/text-preview'

vi.mock('../components/docx-document', async (load) => ({
  ...(await load<object>()),
  renderDocxDocument: async () =>
    '<div class="docx-wrapper"><section><header>页眉</header><p>延迟为四十二毫秒，</p><footer>第 1 页</footer></section><section><p>吞吐稳定没有丢数。</p></section></div>',
}))
vi.mock('../components/excel-preview-workbook', () => ({
  prepareExcelPreview: async () => new ArrayBuffer(1),
}))
vi.mock('@js-preview/excel', () => ({
  default: { init: () => ({ preview: async () => {}, destroy: () => {} }) },
}))
vi.mock('@js-preview/excel/lib/index.css', () => ({}))
vi.mock('pptx-preview', () => ({
  init: (host: HTMLElement) => ({
    preview: async () => {
      const list = document.createElement('div')
      for (const text of ['一', '二']) {
        const slide = document.createElement('div')
        slide.className = 'pptx-preview-slide-wrapper'
        slide.textContent = text
        list.append(slide)
      }
      host.append(list)
    },
  }),
}))

/** jsdom has neither the Custom Highlight API nor a layout. */
class FakeHighlight extends Set<Range> {}
const registry = new Map<string, FakeHighlight>()
const marked = (name = 'source-passage-current') =>
  [...(registry.get(name) ?? [])].map(String)

let root: Root
let host: HTMLDivElement
const scrollTo = vi.fn()
const onLocate = vi.fn<OnLocate>()
const quote = (id: string, content: string, positions?: unknown) =>
  createSourceLocation({ id, content, positions })
const notice = () =>
  host.querySelector<HTMLElement>('[data-passage-notice]')?.dataset
    .passageNotice

async function render(ui: ReactNode) {
  await act(async () => root.render(ui))
  await act(async () => {
    await vi.dynamicImportSettled()
    await new Promise((resolve) => setTimeout(resolve, 40))
  })
}

beforeEach(async () => {
  await setProductLanguage('zh-CN')
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('CSS', { highlights: registry })
  vi.stubGlobal('Highlight', FakeHighlight)
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  const area = () => new DOMRect(0, 400, 200, 20)
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(area)
  Range.prototype.getBoundingClientRect = area
  Element.prototype.scrollTo = scrollTo as typeof Element.prototype.scrollTo
  registry.clear()
  scrollTo.mockClear()
  onLocate.mockClear()
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})

afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('marks the passage in rendered Markdown without touching the document', async () => {
  const content = '# 标题\n\n制度文档**已经过期**，需要尽快更新。\n\n其他内容'
  await render(<MdPreview sourceUrl="/a.md" content={content} />)
  const before = host.querySelector('.prose')!.innerHTML
  await render(
    <MdPreview
      sourceUrl="/a.md"
      content={content}
      location={quote('c1', '制度文档**已经过期**，需要尽快更新。')}
      onLocate={onLocate}
    />,
  )
  expect(marked()).toEqual(['制度文档', '已经过期', '需要尽快更新'])
  expect(host.querySelector('.prose')!.innerHTML).toBe(before)
  expect(onLocate).toHaveBeenLastCalledWith({ key: 'c1', count: 1 })
  expect(scrollTo).toHaveBeenCalled()

  // The same passage again, from another render: the reader is not moved.
  scrollTo.mockClear()
  await render(
    <MdPreview
      sourceUrl="/a.md"
      content={content}
      location={quote('c1', '制度文档**已经过期**，需要尽快更新。')}
      onLocate={onLocate}
    />,
  )
  expect(scrollTo).not.toHaveBeenCalled()

  await act(async () => root.unmount())
  expect(marked()).toEqual([])
  root = createRoot(host)
})

it('steps through a passage that stands in several places', async () => {
  const line = '指标按周统计，口径保持不变。'
  await render(
    <TxtPreview
      sourceUrl="/a.txt"
      content={`${line}\n正文\n${line}`}
      location={quote('c1', line)}
    />,
  )
  expect(marked()).toHaveLength(1)
  expect(marked('source-passage')).toHaveLength(1)
  const [first] = registry.get('source-passage-current')!
  await act(async () =>
    host
      .querySelector<HTMLButtonElement>('button[aria-label="下一处引用"]')!
      .click(),
  )
  const [second] = registry.get('source-passage-current')!
  expect(second.startOffset).toBeGreaterThan(first.startOffset)
  expect(host.querySelector('.reader-count .sr-only')?.textContent).toBe(
    '第 2 处，共 2 处',
  )
})

it('says when the passage is not in the document, and shows the document', async () => {
  await render(
    <TxtPreview
      sourceUrl="/a.txt"
      content="一份完全无关的文档内容"
      location={quote('c1', '制度文档已经过期，需要尽快更新。')}
      onLocate={onLocate}
    />,
  )
  expect(notice()).toBe('missing')
  expect(host.textContent).toContain('一份完全无关的文档内容')
  expect(onLocate).toHaveBeenLastCalledWith({ key: 'c1', count: 0 })
  expect(scrollTo).not.toHaveBeenCalled()
})

it('marks the rows a CSV chunk was made of', async () => {
  await render(
    <CsvPreview
      sourceUrl="/a.csv"
      content={
        'id,date,amount\nu_1,2026-11-01,12.50\nu_2,2026-11-02,13.10\nu_3,2026-11-03,14.20'
      }
      location={quote(
        'c1',
        'id：u_2; date：2026-11-02; amount：13.1 ——a.csv\nid：u_3; date：2026-11-03; amount：14.2 ——a.csv',
      )}
    />,
  )
  expect(
    [...host.querySelectorAll('[data-source-passage="current"]')].map(
      (row) => row.firstElementChild?.textContent,
    ),
  ).toEqual(['u_2', 'u_3'])
})

it('marks a Word passage inside its sandbox and leaves the page furniture out', async () => {
  const arrayBuffer = new ArrayBuffer(4)
  await render(<DocxPreview sourceUrl="/a.docx" arrayBuffer={arrayBuffer} />)
  const frame = host.querySelector('iframe')!
  // jsdom does not load `srcdoc`; the frame gets what the browser would show.
  frame.contentDocument!.body.append(
    ...new DOMParser().parseFromString(frame.srcdoc, 'text/html').body
      .childNodes,
  )
  const inside = new Map<string, FakeHighlight>()
  const view = frame.contentDocument!.defaultView!
  Object.assign(view, {
    CSS: { highlights: inside },
    Highlight: FakeHighlight,
  })
  view.Range.prototype.getBoundingClientRect =
    Range.prototype.getBoundingClientRect
  await act(async () => void frame.dispatchEvent(new Event('load')))
  await render(
    <DocxPreview
      sourceUrl="/a.docx"
      arrayBuffer={arrayBuffer}
      location={quote('c1', '延迟为四十二毫秒，吞吐稳定没有丢数。')}
    />,
  )
  expect([...(inside.get('source-passage-current') ?? [])].map(String)).toEqual(
    ['延迟为四十二毫秒', '吞吐稳定没有丢数'],
  )
  expect(marked()).toEqual([])
  expect(frame.getAttribute('sandbox')).toBe('allow-same-origin')

  // The way back works from inside the document too; other keys stay there.
  const keys: string[] = []
  host.addEventListener('keydown', ({ key }) => keys.push(key))
  const press = (key: string) =>
    frame.contentDocument!.body.dispatchEvent(
      new KeyboardEvent('keydown', { key, bubbles: true }),
    )
  press('ArrowDown')
  press('Escape')
  expect(keys).toEqual(['Escape'])
})

it('outlines the slide a presentation chunk is on', async () => {
  await render(
    <PptPreview
      sourceUrl="/a.pptx"
      arrayBuffer={new ArrayBuffer(4)}
      location={quote('c1', '二', [[2, 0, 0, 0, 0]])}
    />,
  )
  expect(host.querySelector('[data-source-passage]')?.textContent).toBe('二')
  await render(
    <PptPreview
      sourceUrl="/a.pptx"
      arrayBuffer={new ArrayBuffer(4)}
      location={quote('c2', '九', [[9, 0, 0, 0, 0]])}
    />,
  )
  expect(notice()).toBe('missing')
})

it('says that a spreadsheet cannot show the passage', async () => {
  const sheet = new ArrayBuffer(4)
  await render(<ExcelPreview sourceUrl="/a.xlsx" arrayBuffer={sheet} />)
  expect(notice()).toBeUndefined()
  await render(
    <ExcelPreview sourceUrl="/a.xlsx" arrayBuffer={sheet} hasLocation />,
  )
  expect(notice()).toBe('format')
})

it('keeps the focus where it was while a spreadsheet loads', async () => {
  const sheet = document.createElement('div')
  sheet.append(document.createElement('input'))
  const pager = document.createElement('button')
  document.body.append(sheet, pager)
  pager.focus()
  const release = guardFocus(sheet, {})
  expect(sheet.querySelector('input')?.readOnly).toBe(true)
  pager.blur()
  await Promise.resolve()
  expect(document.activeElement).toBe(pager)
  release()
  pager.blur()
  await Promise.resolve()
  expect(document.activeElement).toBe(document.body)
  sheet.remove()
  pager.remove()
})
