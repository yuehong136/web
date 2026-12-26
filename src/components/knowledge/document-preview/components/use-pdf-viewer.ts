import { useCallback, useEffect, useRef, useState } from 'react'
import type { PdfHighlighter } from 'react-pdf-highlighter'
import {
  fitWidth,
  stepZoom,
  type PdfHighlight,
  type PdfPassage,
} from '../pdf-highlights'
import { scrollTarget, scrollToPlace } from './passage-places'

type Highlighter = PdfHighlighter<PdfHighlight>
type Viewer = Highlighter['viewer']

/** The scale a document opens at: it fits the width, but never looms. */
const MAX_OPENING_SCALE = 1.25

/**
 * The highlighter draws its marks through a React root per page. While the text
 * layer of a page is not in the document yet it would start another one with
 * every change, and the oldest could draw last: the marks of the passage before.
 * It draws again by itself once the layer is there.
 */
function drawInPlace(highlighter: Highlighter) {
  const find = highlighter.findOrCreateHighlightLayer.bind(highlighter)
  highlighter.findOrCreateHighlightLayer = (page) => {
    const layer = find(page)
    return layer?.isConnected ? layer : null
  }
}

/**
 * The highlighter starts its viewer when it mounts, which it has done by the
 * time its ref is attached. StrictMode mounts it a second time: another start
 * on the same viewer would draw every page twice, and leave the highlighter
 * listening where the viewer no longer reports that it is ready.
 */
const startOnce = (highlighter: Highlighter) => {
  highlighter.init = () => Promise.resolve()
}

/**
 * The highlighter leaves its viewer running when it unmounts: listeners on the
 * window, rendering that nobody sees, and every page it had drawn. The marks go
 * first, since one still to be drawn looks for its page in the viewer, and only
 * once React has finished the commit that takes the highlighter away.
 */
const release = ({ highlightRoots, viewer }: Highlighter) => {
  for (const { reactRoot } of Object.values(highlightRoots)) reactRoot.unmount()
  // The types leave out both: no viewer yet, and no document any more.
  const shown = viewer as unknown as
    { setDocument: (document: null) => void } | undefined
  shown?.setDocument(null)
}

/**
 * The reader's own view on the PDF viewer of react-pdf-highlighter: the page
 * and scale it shows, and how to move it.
 */
export function usePdfViewer(pageCount: number) {
  const instance = useRef<Highlighter>(null)
  const [viewer, setViewer] = useState<Viewer | null>(null)
  const [visible, setVisible] = useState(false)
  const [page, setPage] = useState(1)
  const [scale, setScale] = useState(1)
  const fitting = useRef<'open' | 'width' | null>('open')
  /** Where the reader was sent; it holds until they scroll themselves. Pages
   * load, scale and resize underneath, and the last page may never reach the
   * top, so the viewer's own page number is no answer until then. */
  const goal = useRef<{
    page: number
    pageWidth?: number
    place: () => { top: number; left: number }
    /** The view has come to rest on it. */
    reached?: boolean
  } | null>(null)

  const applyScale = useCallback((target: Viewer, next: number) => {
    // The library writes its `pdfScaleValue` back whenever the reader is
    // resized. It gets the same value, so that the two never disagree.
    const rounded = Math.round(next * 1000) / 1000
    target.currentScaleValue = String(rounded)
    setScale(rounded)
  }, [])

  const fit = useCallback(
    (target: Viewer) => {
      const width = target.container.clientWidth
      if (!fitting.current || width === 0) return
      const { viewport } = target.getPageView(
        (goal.current?.page ?? target.currentPageNumber) - 1,
      )
      // A page that has not loaded yet still has the first page's size.
      const pageWidth =
        goal.current?.pageWidth ?? viewport.width / viewport.scale
      const next = fitWidth(width, pageWidth)
      applyScale(
        target,
        fitting.current === 'open' ? Math.min(MAX_OPENING_SCALE, next) : next,
      )
    },
    [applyScale],
  )

  const settle = useCallback((target: Viewer) => {
    if (goal.current)
      scrollToPlace(target.container, goal.current.place(), false)
  }, [])

  useEffect(() => {
    if (!viewer) return
    const { container, eventBus } = viewer
    const observer = new ResizeObserver(() => {
      setVisible(container.clientWidth > 0)
      if (!container.clientWidth) return
      fit(viewer)
      settle(viewer)
    })
    observer.observe(container)
    const onPage = ({ pageNumber }: { pageNumber: number }) => {
      if (!goal.current) setPage(pageNumber)
    }
    const onLoaded = () => settle(viewer)
    const onReader = () => {
      if (!goal.current) return
      goal.current = null
      setPage(viewer.currentPageNumber)
    }
    const onScrollEnd = () => {
      if (!goal.current) return
      const frame = container.getBoundingClientRect()
      const sheet = viewer
        .getPageView(goal.current.page - 1)
        .div.getBoundingClientRect()
      if (sheet.bottom >= frame.top && sheet.top <= frame.bottom)
        goal.current.reached = true
      // Something else moved the view, such as a screen reader or a script.
      else if (goal.current.reached) onReader()
    }
    eventBus.on('pagechanging', onPage)
    eventBus.on('pagesloaded', onLoaded)
    const options = { passive: true }
    container.addEventListener('wheel', onReader, options)
    container.addEventListener('touchmove', onReader, options)
    container.addEventListener('pointerdown', onReader)
    container.addEventListener('keydown', onReader)
    container.addEventListener('scrollend', onScrollEnd)
    return () => {
      observer.disconnect()
      eventBus.off('pagechanging', onPage)
      eventBus.off('pagesloaded', onLoaded)
      container.removeEventListener('wheel', onReader)
      container.removeEventListener('touchmove', onReader)
      container.removeEventListener('pointerdown', onReader)
      container.removeEventListener('keydown', onReader)
      container.removeEventListener('scrollend', onScrollEnd)
    }
  }, [viewer, fit, settle])

  const zoomTo = (next: number) => {
    if (!viewer) return
    fitting.current = null
    applyScale(viewer, next)
    settle(viewer)
  }

  return {
    /** For the `ref` of a highlighter that shows one document only. */
    highlighter: useCallback((mounted: Highlighter | null) => {
      instance.current = mounted
      if (!mounted) return
      startOnce(mounted)
      drawInPlace(mounted)
      return () => {
        instance.current = null
        queueMicrotask(() => {
          // StrictMode has put the same one back by now.
          if (instance.current !== mounted) release(mounted)
        })
      }
    }, []),
    /** For the highlighter's `scrollRef`, which it calls when it is ready. */
    onReady: useCallback(() => setViewer(instance.current?.viewer ?? null), []),
    container: viewer?.container,
    visible,
    page,
    scale,
    goToPage: (next: number) => {
      if (!viewer) return
      const target = Math.min(pageCount, Math.max(1, next))
      const place = () => {
        const { container } = viewer
        const sheet = viewer.getPageView(target - 1).div
        return {
          top:
            container.scrollTop +
            sheet.getBoundingClientRect().top -
            container.getBoundingClientRect().top,
          left: container.scrollLeft,
        }
      }
      goal.current = { page: target, place }
      setPage(target)
      scrollToPlace(viewer.container, place(), true)
    },
    goToPassage: (passage: PdfPassage, animate: boolean) => {
      if (!viewer) return
      const place = () => {
        const view = viewer.getPageView(passage.page - 1)
        const sheet = view.div.getBoundingClientRect()
        const unit = view.viewport.scale
        return scrollTarget(viewer.container, {
          top: sheet.top + passage.bounds.y1 * unit,
          bottom: sheet.top + passage.bounds.y2 * unit,
          left: sheet.left + passage.bounds.x1 * unit,
          right: sheet.left + passage.bounds.x2 * unit,
        })
      }
      goal.current = {
        page: passage.page,
        pageWidth: passage.size.width,
        place,
      }
      setPage(passage.page)
      fit(viewer)
      scrollToPlace(viewer.container, place(), animate)
    },
    zoom: (direction: 1 | -1) => zoomTo(stepZoom(scale, direction)),
    fitWidth: () => {
      if (!viewer) return
      fitting.current = 'width'
      fit(viewer)
      settle(viewer)
    },
  }
}
