import {
  memo,
  useEffect,
  useMemo,
  useState,
  type ComponentProps,
  type FC,
  type KeyboardEvent,
} from 'react'
import { useTranslation } from 'react-i18next'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { Highlight, PdfHighlighter } from 'react-pdf-highlighter'
import { ErrorBoundary } from '@/components/ui/error-boundary'
import type { SourceLocation } from '@/lib/knowledge/source-location'
import 'react-pdf-highlighter/dist/style.css'
import '@/components/knowledge/document-preview/components/pdf-preview.css'
import {
  groupPassages,
  loadPageSizes,
  toHighlights,
  type PdfHighlight,
  type PdfPassage,
} from '../pdf-highlights'
import type { OnLocate } from '../types'
import { PassageControls, PassageNotice } from './passage-controls'
import { PdfToolbar } from './pdf-toolbar'
import { ErrorState, LoadingState } from './preview-state'
import { usePassage, type PassageMatches } from './use-passage'
import { usePdfDocument } from './use-pdf-document'
import { usePdfViewer } from './use-pdf-viewer'

type HighlighterProps = ComponentProps<typeof PdfHighlighter<PdfHighlight>>

// Stable props keep the viewer still while the toolbar around it updates.
const selectWithAlt = (event: MouseEvent) => event.altKey
const ignoreSelection = () => null
const ignoreScroll = () => {}
const NO_HIGHLIGHTS: PdfHighlight[] = []

/** The areas of a passage, by the size of the page each of them is on. */
function usePdfPassages(document: PDFDocumentProxy, location?: SourceLocation) {
  const [matches, setMatches] = useState<PassageMatches<PdfPassage> | null>(
    null,
  )
  useEffect(() => {
    if (!location) return
    let active = true
    const { key, rects } = location
    loadPageSizes(document, rects).then((sizes) => {
      if (active) setMatches({ key, items: groupPassages(rects, sizes) })
    })
    return () => {
      active = false
    }
  }, [document, location])
  return matches
}

/** pdf.js draws a page again on every zoom. Only an arrival may pulse. */
const createHighlightTransform = (): HighlighterProps['highlightTransform'] => {
  let pulsed = 0
  return (highlight, key) => (
    <div
      key={`${key}:${highlight.visit}`}
      data-pdf-highlight-focus={highlight.current}
      data-pdf-highlight-pulse={
        (highlight.current && highlight.visit !== pulsed) || undefined
      }
      onAnimationEnd={() => {
        pulsed = highlight.visit
      }}
    >
      <Highlight
        isScrolledTo={highlight.current}
        position={highlight.position}
        comment={highlight.comment}
      />
    </div>
  )
}

const PdfBody: FC<{
  pdfDocument: PDFDocumentProxy
  location?: SourceLocation
  onLocate?: OnLocate
}> = ({ pdfDocument, location, onLocate }) => {
  const { t } = useTranslation()
  const pageCount = pdfDocument.numPages
  const {
    highlighter,
    onReady,
    container,
    visible,
    page,
    scale,
    goToPage,
    goToPassage,
    zoom,
    fitWidth,
  } = usePdfViewer(pageCount)
  const matches = usePdfPassages(pdfDocument, location)
  const { index, visit, count, go } = usePassage({
    location,
    onLocate,
    matches,
    visible,
    reveal: goToPassage,
  })
  // The library draws new highlights at once, and fails without its viewer.
  const places = container && count ? matches?.items : undefined
  const highlights = useMemo(
    () => (places ? toHighlights(places, index, visit) : NO_HIGHLIGHTS),
    [places, index, visit],
  )

  const [highlightTransform] = useState(createHighlightTransform)

  const documentLabel = t('knowledge.preview.documentPreview')
  useEffect(() => {
    if (!container) return
    container.setAttribute('tabindex', '0')
    container.setAttribute('role', 'region')
    container.setAttribute('aria-label', documentLabel)
  }, [container, documentLabel])

  const handleKeyDown = (event: KeyboardEvent) => {
    if (
      event.defaultPrevented ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.target instanceof HTMLInputElement
    )
      return
    const turns = event.target === container && !overflowsSideways(container)
    if (event.key === '+' || event.key === '=') zoom(1)
    else if (event.key === '-') zoom(-1)
    else if (event.key === '0') fitWidth()
    else if (event.key === 'ArrowLeft' && turns) goToPage(page - 1)
    else if (event.key === 'ArrowRight' && turns) goToPage(page + 1)
    else return
    event.preventDefault()
  }

  return (
    <div className="pdf-reader" onKeyDown={handleKeyDown}>
      <PdfToolbar
        page={page}
        pageCount={pageCount}
        scale={scale}
        onPageChange={goToPage}
        onZoom={zoom}
        onFitWidth={fitWidth}
      >
        <PassageControls index={index} count={count} onGo={go} />
      </PdfToolbar>
      {count === 0 && <PassageNotice reason="missing" />}
      <div className="pdf-highlighter-container">
        <PdfHighlighter<PdfHighlight>
          ref={highlighter}
          pdfDocument={pdfDocument}
          pdfScaleValue={String(scale)}
          enableAreaSelection={selectWithAlt}
          onScrollChange={ignoreScroll}
          scrollRef={onReady}
          onSelectionFinished={ignoreSelection}
          highlightTransform={highlightTransform}
          highlights={highlights}
        />
      </div>
    </div>
  )
}

const overflowsSideways = (element: Element) =>
  element.scrollWidth > element.clientWidth

interface PdfPreviewProps {
  objectUrl?: string
  sourceUrl: string
  location?: SourceLocation
  onLocate?: OnLocate
}

const PdfFailure: FC<{ sourceUrl: string }> = ({ sourceUrl }) => {
  const { t } = useTranslation()
  return (
    <ErrorState
      fileKind="pdf"
      title={t('knowledge.preview.pdfRenderFailed')}
      message={t('knowledge.preview.tryOpenInNewWindow')}
      url={sourceUrl}
    />
  )
}

const LoadedPdf: FC<PdfPreviewProps & { objectUrl: string }> = ({
  objectUrl,
  sourceUrl,
  location,
  onLocate,
}) => {
  const { t } = useTranslation()
  const pdf = usePdfDocument(objectUrl)
  if (pdf.kind === 'loading')
    return <LoadingState message={t('knowledge.preview.renderingPdf')} />
  if (pdf.kind === 'failed') return <PdfFailure sourceUrl={sourceUrl} />
  return (
    <PdfBody
      pdfDocument={pdf.document}
      location={location}
      onLocate={onLocate}
    />
  )
}

const PdfPreviewInner: FC<PdfPreviewProps> = ({ objectUrl, ...props }) => {
  const { t } = useTranslation()
  if (!objectUrl) {
    return (
      <ErrorState
        fileKind="pdf"
        title={t('knowledge.preview.pdfLoadFailed')}
        message={t('knowledge.preview.unknownError')}
        url={props.sourceUrl}
      />
    )
  }

  // Page, scale, passage and failure all belong to one document.
  return (
    <ErrorBoundary
      key={objectUrl}
      fallback={() => <PdfFailure sourceUrl={props.sourceUrl} />}
    >
      <LoadedPdf objectUrl={objectUrl} {...props} />
    </ErrorBoundary>
  )
}

export const PdfPreview = memo(PdfPreviewInner)
