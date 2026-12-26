import { act, StrictMode, useEffect, useLayoutEffect, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createSourceLocation } from '@/lib/knowledge/source-location'
import { setProductLanguage } from '@/locales/i18n'
import type { PdfHighlight } from '../pdf-highlights'
import type { OnLocate } from '../types'
import { PdfPreview } from '../components/pdf-preview'

/** What the installed library offers the reader, without pdf.js behind it. */
const fake = vi.hoisted(() => {
  const listeners = new Map<string, Set<(event: object) => void>>()
  return {
    sizes: [] as { width: number; height: number }[],
    props: {} as {
      pdfDocument: { url: string }
      pdfScaleValue: string
      highlights: PdfHighlight[]
    },
    renders: 0,
    listeners,
    /** The documents pdf.js was asked for; each arrives when the test says. */
    tasks: [] as {
      url: string
      resolve: () => void
      reject: () => void
      destroy: ReturnType<typeof vi.fn>
    }[],
    unmountMark: vi.fn(),
    layer: null as Element | null,
    start: vi.fn(async () => undefined),
    highlighter: {} as {
      findOrCreateHighlightLayer: (page: number) => Element | null
    },
    /** Leaves the arrival of a document to the test. */
    slow: false,
    viewer: {
      setDocument: vi.fn(),
      container: null as unknown as HTMLDivElement,
      currentPageNumber: 1,
      currentScaleValue: '',
      eventBus: {
        on: (name: string, listener: (event: object) => void) => {
          if (!listeners.has(name)) listeners.set(name, new Set())
          listeners.get(name)!.add(listener)
        },
        off: (name: string, listener: (event: object) => void) =>
          void listeners.get(name)?.delete(listener),
      },
      getPageView: (index: number): unknown => {
        const scale = Number(fake.viewer.currentScaleValue || 1) * (96 / 72)
        const { width } = fake.sizes[index]
        return {
          viewport: { width: width * scale, scale },
          div: {
            getBoundingClientRect: () => ({
              top: index * 1000 - fake.viewer.container.scrollTop,
              bottom: index * 1000 + 900 - fake.viewer.container.scrollTop,
              left: 0,
            }),
          },
        }
      },
    },
  }
})

vi.mock('react-pdf-highlighter/dist/style.css', () => ({}))
vi.mock('pdfjs-dist', () => ({
  GlobalWorkerOptions: {},
  getDocument: ({ url }: { url: string }) => {
    const { promise, resolve, reject } = Promise.withResolvers<object>()
    const task = {
      url,
      resolve: () => resolve(Object.assign(Object.create(document_), { url })),
      reject: () => reject(new Error('secret of the server')),
      destroy: vi.fn(async () => undefined),
    }
    fake.tasks.push(task)
    if (!fake.slow) task.resolve()
    return { promise, destroy: task.destroy }
  },
}))
vi.mock('react-pdf-highlighter', () => ({
  PdfHighlighter: ({
    ref,
    scrollRef,
    ...props
  }: {
    ref: (highlighter: object) => () => void
    scrollRef: (scroll: () => void) => void
    pdfDocument: { url: string }
    pdfScaleValue: string
    highlights: PdfHighlight[]
  }) => {
    fake.props = props
    // The library is a class; the reader works on its instance, which starts
    // its viewer on mounting, before the ref is attached.
    const [highlighter] = useState(() => ({
      viewer: fake.viewer,
      init: fake.start,
      highlightRoots: { 3: { reactRoot: { unmount: fake.unmountMark } } },
      findOrCreateHighlightLayer: () => fake.layer,
    }))
    useLayoutEffect(() => {
      fake.highlighter = highlighter
      void highlighter.init()
      return ref(highlighter)
    }, [highlighter, ref])
    useEffect(() => scrollRef(() => undefined), [scrollRef])
    return null
  },
  Highlight: () => null,
}))

const document_ = {
  get numPages() {
    return fake.sizes.length
  },
  getPage: async (page: number) => ({
    getViewport: () => fake.sizes[page - 1],
  }),
}

let root: Root
let host: HTMLDivElement
let readerWidth: number
let resize: () => void
const scrollTo = vi.fn()
const onLocate = vi.fn<OnLocate>()

const chunk = (id: string, positions: number[][]) =>
  createSourceLocation({ id, content: 'passage', positions })
const FIRST = [[3, 60, 500, 100, 115]]

const render = async (
  location?: ReturnType<typeof chunk>,
  objectUrl = 'blob:a',
) =>
  act(async () =>
    root.render(
      <PdfPreview
        objectUrl={objectUrl}
        sourceUrl="/a.pdf"
        location={location}
        onLocate={onLocate}
      />,
    ),
  )
const button = (label: string) =>
  host.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!
const click = (label: string) => act(async () => button(label).click())
const field = () => host.querySelector<HTMLInputElement>('input')!
const type = async (value: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(field(), value)
    field().dispatchEvent(new Event('input', { bubbles: true }))
  })
const press = async (
  key: string,
  options: KeyboardEventInit = {},
  target: Element = field(),
) => {
  const event = new KeyboardEvent('keydown', {
    key,
    bubbles: true,
    cancelable: true,
    ...options,
  })
  await act(async () => void target.dispatchEvent(event))
  return event
}

beforeEach(async () => {
  await setProductLanguage('zh-CN')
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  readerWidth = 700
  resize = () => undefined
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: () => void) {
        resize = callback
      }
      observe() {
        resize()
      }
      unobserve() {}
      disconnect() {}
    },
  )
  scrollTo.mockClear()
  onLocate.mockClear()
  fake.listeners.clear()
  fake.tasks = []
  fake.slow = false
  fake.viewer.setDocument.mockClear()
  fake.unmountMark.mockClear()
  fake.start.mockClear()
  fake.sizes = Array.from({ length: 12 }, (_, index) =>
    index === 8 ? { width: 842, height: 595 } : { width: 595, height: 842 },
  )
  fake.viewer.currentPageNumber = 1
  fake.viewer.currentScaleValue = ''
  const container = document.createElement('div')
  Object.defineProperty(container, 'clientWidth', { get: () => readerWidth })
  container.scrollTo = ((options: ScrollToOptions) => {
    container.scrollTop = options.top ?? 0
    scrollTo(options)
  }) as typeof container.scrollTo
  fake.viewer.container = container
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})

afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.unstubAllGlobals()
})

describe('a cited passage in a PDF', () => {
  it('is scrolled to once, whatever renders or refetches afterwards', async () => {
    await render(chunk('a', FIRST))
    expect(field().value).toBe('3')
    expect(fake.props.highlights).toHaveLength(1)
    expect(scrollTo).toHaveBeenCalled()
    expect(onLocate).toHaveBeenLastCalledWith({ key: 'a', count: 1 })

    const { highlights } = fake.props
    scrollTo.mockClear()
    await render(chunk('a', [...FIRST]))
    await render(chunk('a', [...FIRST]))
    expect(scrollTo).not.toHaveBeenCalled()
    expect(fake.props.highlights).toHaveLength(highlights.length)

    await render(chunk('b', [[6, 60, 500, 100, 115]]))
    expect(field().value).toBe('6')
    expect(scrollTo).toHaveBeenCalled()
  })

  it('keeps the same highlights while only the toolbar changes', async () => {
    await render(chunk('a', FIRST))
    const { highlights } = fake.props
    await click('放大 (+)')
    expect(fake.props.highlights).toBe(highlights)
  })

  it('is measured by its own page, landscape or not', async () => {
    await render(
      chunk('a', [
        [3, 60, 500, 100, 115],
        [9, 60, 800, 100, 115],
      ]),
    )
    expect(
      fake.props.highlights.map(({ position }) => [
        position.boundingRect.width,
        position.boundingRect.height,
      ]),
    ).toEqual([
      [595, 842],
      [842, 595],
    ])
  })

  it('says so when it has no usable position, and still shows the document', async () => {
    await render(chunk('a', [[8, 7, 7, 7, 7]]))
    expect(host.querySelector('[data-passage-notice]')?.textContent).toBe(
      '没有在原文中找到这段引用的位置，下面是完整文档。',
    )
    expect(onLocate).toHaveBeenLastCalledWith({ key: 'a', count: 0 })
    expect(fake.props.highlights).toEqual([])
    expect(host.querySelector('[data-passage-controls]')).toBeNull()
    expect(scrollTo).not.toHaveBeenCalled()
    expect(field().value).toBe('1')
  })

  it('steps through its places and names the current one', async () => {
    await render(
      chunk('a', [
        [3, 60, 500, 100, 115],
        [9, 60, 800, 100, 115],
      ]),
    )
    const count = () =>
      host.querySelector('.reader-count .sr-only')?.textContent
    expect(count()).toBe('第 1 处，共 2 处')
    expect(button('上一处引用').getAttribute('aria-disabled')).toBe('true')

    await click('下一处引用')
    expect(count()).toBe('第 2 处，共 2 处')
    expect(field().value).toBe('9')
    expect(fake.props.highlights.map(({ current }) => current)).toEqual([
      false,
      true,
    ])
    expect(scrollTo).toHaveBeenLastCalledWith(
      expect.objectContaining({ behavior: 'smooth' }),
    )
    // At the end the button stays focusable and does nothing.
    scrollTo.mockClear()
    await click('下一处引用')
    expect(count()).toBe('第 2 处，共 2 处')
    expect(scrollTo).not.toHaveBeenCalled()
  })

  it('waits while the reader is hidden', async () => {
    readerWidth = 0
    await render(chunk('a', FIRST))
    expect(scrollTo).not.toHaveBeenCalled()
    readerWidth = 700
    await act(async () => resize())
    expect(scrollTo).toHaveBeenCalled()
    expect(field().value).toBe('3')
  })
})

describe('the PDF toolbar', () => {
  it('jumps to a typed page and stays within the document', async () => {
    await render()
    expect(button('上一页').getAttribute('aria-disabled')).toBe('true')
    await type('5')
    await press('Enter')
    expect(field().value).toBe('5')
    await type('９９')
    await press('Enter')
    expect(field().value).toBe('12')
    expect(button('下一页').getAttribute('aria-disabled')).toBe('true')
    await type('abc')
    await press('Enter')
    expect(field().value).toBe('12')
    await click('上一页')
    expect(field().value).toBe('11')
  })

  it('drops a typed page on Escape before anything around it closes', async () => {
    await render()
    const outside = vi.fn()
    document.body.addEventListener('keydown', outside, { once: true })
    await type('5')
    await press('Escape')
    expect(field().value).toBe('1')
    expect(outside).not.toHaveBeenCalled()
    await press('Escape')
    expect(outside).toHaveBeenCalledOnce()
  })

  it('leaves Enter to an input method that is composing', async () => {
    await render()
    await type('5')
    await press('Enter', { isComposing: true })
    expect(field().value).toBe('5')
    expect(scrollTo).not.toHaveBeenCalled()
  })

  it('writes one scale to the viewer and to the library', async () => {
    await render()
    const scale = () => [
      fake.viewer.currentScaleValue,
      fake.props.pdfScaleValue,
      host.querySelector('.pdf-scale')?.textContent,
    ]
    // 700px less the gutter over a page of 595pt.
    expect(scale()).toEqual(['0.862', '0.862', '86%'])
    await click('放大 (+)')
    expect(scale()).toEqual(['1', '1', '100%'])
    // A chosen scale survives a resize; a fitted one follows it.
    readerWidth = 420
    await act(async () => resize())
    expect(scale()).toEqual(['1', '1', '100%'])
    await click('适合宽度')
    expect(scale()).toEqual(['0.509', '0.509', '51%'])
    readerWidth = 700
    await act(async () => resize())
    expect(scale()).toEqual(['0.862', '0.862', '86%'])
  })

  it('zooms and turns pages from the keyboard', async () => {
    await render()
    const reader = host.querySelector('.pdf-reader')!
    reader.append(fake.viewer.container)
    await press('+', {}, reader)
    expect(fake.viewer.currentScaleValue).toBe('1')
    await press('0', {}, reader)
    expect(fake.viewer.currentScaleValue).toBe('0.862')
    await press('+', { ctrlKey: true }, reader)
    expect(fake.viewer.currentScaleValue).toBe('0.862')
    await press('ArrowRight', {}, fake.viewer.container)
    expect(field().value).toBe('2')
  })

  it('follows the page the reader scrolls to', async () => {
    await render(chunk('a', FIRST))
    const turn = (pageNumber: number) =>
      act(async () => {
        fake.viewer.currentPageNumber = pageNumber
        fake.listeners
          .get('pagechanging')
          ?.forEach((listener) => listener({ pageNumber }))
      })
    // Pages passing by on the way there are not where the reader is.
    await turn(2)
    expect(field().value).toBe('3')
    await act(async () =>
      fake.viewer.container.dispatchEvent(new Event('wheel')),
    )
    await turn(7)
    expect(field().value).toBe('7')
  })

  it('follows a view that something else moved, once it had arrived', async () => {
    await render(chunk('a', FIRST))
    const { container } = fake.viewer
    const rest = (scrollTop: number, pageNumber: number) =>
      act(async () => {
        container.scrollTop = scrollTop
        fake.viewer.currentPageNumber = pageNumber
        container.dispatchEvent(new Event('scrollend'))
      })
    // The first half of a long way there ends short of the page.
    await rest(500, 1)
    expect(field().value).toBe('3')
    await rest(2000, 3)
    await rest(6000, 7)
    expect(field().value).toBe('7')
  })
})

describe('the document behind the reader', () => {
  const settle = (run: () => void) =>
    act(async () => {
      run()
      await new Promise((resolve) => setTimeout(resolve, 0))
    })

  it('ends the worker of a document that was left while it loaded', async () => {
    fake.slow = true
    await render(undefined, 'blob:a')
    await render(undefined, 'blob:b')
    const [first, second] = fake.tasks
    expect(first.destroy).toHaveBeenCalledOnce()
    expect(second.destroy).not.toHaveBeenCalled()
    // The slow one arrives last, and must not take the place of the other.
    await settle(second.resolve)
    await settle(first.resolve)
    expect(fake.props.pdfDocument.url).toBe('blob:b')
    expect(host.querySelector('.pdf-reader')).not.toBeNull()

    await act(async () => root.render(null))
    expect(second.destroy).toHaveBeenCalledOnce()
  })

  it('lets a page be marked only once its text is in the document', async () => {
    // Every change before that would leave one more root on the same layer,
    // and the first of them may be the last to draw.
    await render(chunk('a', FIRST))
    fake.layer = document.createElement('div')
    const layer = () => fake.highlighter.findOrCreateHighlightLayer(3)
    expect(layer()).toBeNull()
    host.append(fake.layer)
    expect(layer()).toBe(fake.layer)
  })

  it('starts its viewer once where React mounts everything twice', async () => {
    const page = (
      <StrictMode>
        <PdfPreview
          objectUrl="blob:a"
          sourceUrl="/a.pdf"
          location={chunk('a', FIRST)}
          onLocate={onLocate}
        />
      </StrictMode>
    )
    await act(async () => root.render(page))
    expect(fake.start).toHaveBeenCalledOnce()
    expect(fake.viewer.setDocument).not.toHaveBeenCalled()
    expect(field().value).toBe('3')
    expect(fake.props.highlights).toHaveLength(1)
    // The document of the first mount ended with it.
    expect(fake.tasks.map(({ destroy }) => destroy.mock.calls.length)).toEqual([
      1, 0,
    ])
    await act(async () => root.render(null))
    expect(fake.viewer.setDocument.mock.calls).toEqual([[null]])
  })

  it('says nothing about a document that fails after it was left', async () => {
    const report = vi.spyOn(console, 'error').mockImplementation(() => {})
    fake.slow = true
    await render(undefined, 'blob:a')
    await render(undefined, 'blob:b')
    await settle(fake.tasks[0].reject)
    expect(host.querySelector('[role="alert"]')).toBeNull()
    expect(report).not.toHaveBeenCalled()

    await settle(fake.tasks[1].reject)
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('PDF')
    expect(host.textContent).not.toContain('secret')
    // The next document is not held to the failure of this one.
    fake.slow = false
    await render(undefined, 'blob:c')
    expect(host.querySelector('[role="alert"]')).toBeNull()
    expect(fake.props.pdfDocument.url).toBe('blob:c')
    report.mockRestore()
  })

  it('stops the viewer when it leaves the page or changes the document', async () => {
    const { setDocument } = fake.viewer
    await render(chunk('a', FIRST), 'blob:a')
    await render(chunk('b', FIRST), 'blob:a')
    expect(setDocument).not.toHaveBeenCalled()
    await render(chunk('c', FIRST), 'blob:b')
    expect(setDocument.mock.calls).toEqual([[null]])
    // A mark that is still to be drawn would look for its page in the viewer.
    expect(fake.unmountMark).toHaveBeenCalledBefore(setDocument)
    expect(field().value).toBe('3')
    await act(async () => root.render(null))
    expect(setDocument.mock.calls).toEqual([[null], [null]])
    expect([...fake.listeners.values()].every(({ size }) => !size)).toBe(true)
  })
})
