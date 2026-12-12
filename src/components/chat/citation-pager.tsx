import type { KeyboardEvent } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'

const BUTTON =
  'inline-flex size-8 pointer-coarse:size-9 items-center justify-center rounded-radius-md text-fg-muted hover:bg-fill-hover hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-line-focus aria-disabled:opacity-40 aria-disabled:cursor-default'

/** A position in this set, distinct from a possibly sparse citation number.
 * At either end, keep focus on the key the reader just pressed. */
export function CitationPager({
  position,
  count,
  onStep,
}: {
  position: number
  count: number
  onStep: (delta: number) => void
}) {
  const { t } = useTranslation()
  if (count < 2 || position < 0 || position >= count) return null
  const navigate = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    event.stopPropagation()
    const delta = event.key === 'ArrowLeft' ? -1 : 1
    if (position + delta >= 0 && position + delta < count) onStep(delta)
  }
  return (
    <span className="inline-flex shrink-0 items-center text-xs text-fg-muted">
      <button
        type="button"
        className={BUTTON}
        data-citation-action="previous"
        tabIndex={position === 0 ? -1 : 0}
        onKeyDown={navigate}
        aria-label={t('chat.citation.previous')}
        title={t('chat.citation.previous')}
        aria-disabled={position === 0}
        onClick={() => position > 0 && onStep(-1)}
      >
        <ChevronLeft aria-hidden className="size-icon-sm" />
      </button>
      <span
        className="font-mono tabular-nums"
        aria-live="polite"
        aria-atomic="true"
      >
        {position + 1}/{count}
      </span>
      <button
        type="button"
        className={BUTTON}
        data-citation-action="next"
        tabIndex={position === count - 1 ? -1 : 0}
        onKeyDown={navigate}
        aria-label={t('chat.citation.next')}
        title={t('chat.citation.next')}
        aria-disabled={position === count - 1}
        onClick={() => position < count - 1 && onStep(1)}
      >
        <ChevronRight aria-hidden className="size-icon-sm" />
      </button>
    </span>
  )
}
