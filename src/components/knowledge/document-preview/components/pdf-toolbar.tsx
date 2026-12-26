import {
  useEffect,
  useRef,
  useState,
  type FC,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import {
  ChevronLeft,
  ChevronRight,
  MoveHorizontal,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { MAX_ZOOM, MIN_ZOOM } from '../pdf-highlights'
import { ReaderButton } from './passage-controls'

/** The page number, which is also where to type another one. */
const PageField: FC<{
  page: number
  pageCount: number
  onPageChange: (page: number) => void
}> = ({ page, pageCount, onPageChange }) => {
  const { t } = useTranslation()
  const [draft, setDraft] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)

  // The next number typed replaces this one instead of extending it.
  useEffect(() => {
    if (draft === null && document.activeElement === input.current)
      input.current?.select()
  }, [draft, page])

  const commit = () => {
    if (draft === null) return
    setDraft(null)
    const next = Number.parseInt(draft.normalize('NFKC'), 10)
    if (Number.isFinite(next) && next !== page)
      onPageChange(Math.min(pageCount, Math.max(1, next)))
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Enter') {
      event.preventDefault()
      commit()
    } else if (event.key === 'Escape' && draft !== null) {
      // The first Escape drops the draft; it must not close the panel too.
      event.preventDefault()
      event.stopPropagation()
      setDraft(null)
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault()
      const next = page + (event.key === 'ArrowUp' ? 1 : -1)
      setDraft(null)
      if (next >= 1 && next <= pageCount) onPageChange(next)
    }
  }

  return (
    <span className="pdf-page">
      <input
        ref={input}
        type="text"
        inputMode="numeric"
        enterKeyHint="go"
        autoComplete="off"
        className="pdf-page-input"
        style={{ width: `${String(pageCount).length + 2}ch` }}
        aria-label={t('knowledge.preview.pageInput', { count: pageCount })}
        value={draft ?? page}
        onChange={(event) => setDraft(event.target.value)}
        onFocus={(event) => event.target.select()}
        onBlur={commit}
        onKeyDown={handleKeyDown}
      />
      <span aria-hidden="true">/ {pageCount}</span>
    </span>
  )
}

export const PdfToolbar: FC<{
  page: number
  pageCount: number
  scale: number
  onPageChange: (page: number) => void
  onZoom: (direction: 1 | -1) => void
  onFitWidth: () => void
  /** The controls of the cited passage. */
  children?: ReactNode
}> = ({
  page,
  pageCount,
  scale,
  onPageChange,
  onZoom,
  onFitWidth,
  children,
}) => {
  const { t } = useTranslation()
  return (
    <div
      role="toolbar"
      aria-label={t('knowledge.preview.readerTools')}
      className="pdf-toolbar"
    >
      <div className="reader-group">
        <ReaderButton
          label={t('knowledge.preview.previousPage')}
          atEnd={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          <ChevronLeft aria-hidden="true" />
        </ReaderButton>
        <PageField
          page={page}
          pageCount={pageCount}
          onPageChange={onPageChange}
        />
        <ReaderButton
          label={t('knowledge.preview.nextPage')}
          atEnd={page >= pageCount}
          onClick={() => onPageChange(page + 1)}
        >
          <ChevronRight aria-hidden="true" />
        </ReaderButton>
      </div>
      {children}
      <div className="reader-group">
        <ReaderButton
          label={t('knowledge.preview.zoomOut')}
          atEnd={scale <= MIN_ZOOM}
          onClick={() => onZoom(-1)}
        >
          <ZoomOut aria-hidden="true" />
        </ReaderButton>
        <span className="reader-count pdf-scale" aria-live="polite">
          {Math.round(scale * 100)}%
        </span>
        <ReaderButton
          label={t('knowledge.preview.zoomIn')}
          atEnd={scale >= MAX_ZOOM}
          onClick={() => onZoom(1)}
        >
          <ZoomIn aria-hidden="true" />
        </ReaderButton>
        <ReaderButton
          label={t('knowledge.preview.fitWidth')}
          onClick={onFitWidth}
        >
          <MoveHorizontal aria-hidden="true" />
        </ReaderButton>
      </div>
    </div>
  )
}
