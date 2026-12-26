import { memo, useCallback, useEffect, useRef, useState, type FC } from 'react'
import { ScanLine, ZoomIn, ZoomOut } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { findQuote, indexText } from '@/lib/knowledge/quote-anchor'
import type { SourceLocation } from '@/lib/knowledge/source-location'
import type { OnLocate } from '../types'
import { PassageControls, PassageNotice } from './passage-controls'
import { areaOf, scrollTarget, scrollToPlace } from './passage-places'
import { ErrorState, LoadingState } from './preview-state'
import {
  renderDocxDocument,
  setPreviewMarks,
  stepDocxZoom,
} from './docx-document'
import { useRenderedPassage } from './use-passage'

interface DocumentResult {
  input?: ArrayBuffer
  html?: string
  failed?: boolean
}

/** Page furniture repeats on every page, also in the middle of a passage. */
const NOT_BODY = 'style, script, header, footer'

const DocxPreviewInner: FC<{
  arrayBuffer?: ArrayBuffer
  sourceUrl: string
  location?: SourceLocation
  onLocate?: OnLocate
}> = ({ arrayBuffer, sourceUrl, location, onLocate }) => {
  const { t } = useTranslation()
  const frame = useRef<HTMLIFrameElement>(null)
  const [result, setResult] = useState<DocumentResult>({})
  const [zoom, setZoom] = useState<number | null>(null)
  const [layout, setLayout] = useState({ width: 0, pages: 0, viewport: 0 })
  /** The document the frame has loaded, once there is text to look through. */
  const [loaded, setLoaded] = useState<Document | null>(null)
  const ready = result.input === arrayBuffer && Boolean(result.html)
  const failed = result.input === arrayBuffer && result.failed
  const fitZoom = layout.width
    ? Math.max(
        5,
        Math.min(
          100,
          Math.floor(((layout.viewport - 32) / layout.width) * 100),
        ),
      )
    : 100
  const scale = zoom ?? fitZoom

  useEffect(() => {
    let active = true
    const parse = async () => {
      try {
        if (!arrayBuffer) throw new Error('Missing Word content')
        const html = await renderDocxDocument(arrayBuffer)
        if (active) {
          setResult({ input: arrayBuffer, html })
          setZoom(null)
        }
      } catch {
        if (active) setResult({ input: arrayBuffer, failed: true })
      }
    }
    void parse()
    return () => {
      active = false
    }
  }, [arrayBuffer])

  useEffect(() => {
    if (!ready || !frame.current) return
    const element = frame.current
    const measure = () => {
      const doc = element.contentDocument
      if (!doc) return
      const pages = [
        ...doc.querySelectorAll<HTMLElement>('.docx-wrapper > section'),
      ]
      setLayout({
        width: Math.max(
          0,
          ...pages.map((page) => Math.max(page.offsetWidth, page.scrollWidth)),
        ),
        pages: pages.length,
        viewport: element.clientWidth,
      })
    }
    element.addEventListener('load', measure)
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    measure()
    return () => {
      element.removeEventListener('load', measure)
      observer.disconnect()
    }
  }, [ready, result.html])

  const applyFrameStyle = useCallback(() => {
    const doc = frame.current?.contentDocument
    if (!doc) return
    doc.documentElement.style.setProperty('--preview-zoom', String(scale / 100))
    setPreviewMarks(doc)
  }, [scale])
  useEffect(applyFrameStyle, [applyFrameStyle, result.html])

  // A key pressed in the frame stays in it. Escape is the reader's way back,
  // also after they have clicked into the document or tabbed there.
  useEffect(() => {
    if (!loaded) return
    const passOn = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.isComposing)
        frame.current?.dispatchEvent(
          new KeyboardEvent('keydown', {
            key: event.key,
            code: event.code,
            bubbles: true,
            cancelable: true,
          }),
        )
    }
    loaded.addEventListener('keydown', passOn)
    return () => loaded.removeEventListener('keydown', passOn)
  }, [loaded])

  const passage = useRenderedPassage({
    location,
    onLocate,
    frame,
    rendered: ready ? loaded : null,
    find: ({ text }) => {
      const body = loaded?.querySelector('.docx-wrapper')
      if (!body) return []
      const index = indexText(body, NOT_BODY)
      return findQuote(index.text, text).map(index.toRanges)
    },
    reveal: (places, animate) => {
      const scroller = loaded?.scrollingElement
      const area = areaOf(places)
      if (!scroller || !area) return
      // Some browsers measure a zoomed page in its own, unzoomed pixels.
      const unit =
        scroller.clientWidth /
          (loaded?.body.getBoundingClientRect().width ?? 0) || 1
      scrollToPlace(
        scroller,
        scrollTarget(scroller, {
          top: area.top * unit,
          bottom: area.bottom * unit,
          left: area.left * unit,
          right: area.right * unit,
        }),
        animate,
      )
    },
  })

  if (failed)
    return (
      <ErrorState
        fileKind="docx"
        title={t('knowledge.preview.documentPreviewFailed')}
        message={t('previewErrors.view.unreadable')}
        url={sourceUrl}
      />
    )
  if (!ready)
    return <LoadingState message={t('knowledge.preview.loadingDocument')} />

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-surface">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-space-sm border-b border-line px-space-md py-space-xs">
        <span className="text-sm text-fg-muted" aria-live="polite">
          {t('knowledge.preview.pageCount', { count: layout.pages })}
        </span>
        <PassageControls
          index={passage.index}
          count={passage.count}
          onGo={passage.go}
        />
        <div className="flex items-center gap-space-xs">
          <Button
            variant="ghost"
            size="sm"
            aria-label={t('common.documentImage.zoomOut')}
            disabled={scale <= 5}
            onClick={() => setZoom(stepDocxZoom(scale, -1))}
          >
            <ZoomOut className="size-icon-sm" />
          </Button>
          <span className="text-sm text-fg tabular-nums">{scale}%</span>
          <Button
            variant="ghost"
            size="sm"
            aria-label={t('common.documentImage.zoomIn')}
            disabled={scale >= 200}
            onClick={() => setZoom(stepDocxZoom(scale, 1))}
          >
            <ZoomIn className="size-icon-sm" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            aria-label={t('knowledge.preview.fitWidth')}
            onClick={() => setZoom(null)}
          >
            <ScanLine className="size-icon-sm" />
          </Button>
        </div>
      </div>
      {passage.count === 0 && <PassageNotice reason="missing" />}
      <iframe
        ref={frame}
        title={t('knowledge.preview.documentPreview')}
        sandbox="allow-same-origin"
        referrerPolicy="no-referrer"
        srcDoc={result.html}
        onLoad={(event) => {
          applyFrameStyle()
          setLoaded(event.currentTarget.contentDocument)
        }}
        // As light as its pages, or a dark theme gets white all around them.
        className="min-h-0 w-full flex-1 border-0 bg-sunken scheme-light"
      />
    </div>
  )
}

export const DocxPreview = memo(DocxPreviewInner)
