import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { cn } from '@/lib/utils'

export interface ScrollLoadMoreProps {
  hasMore: boolean
  loading: boolean
  /** The last page failed: it is asked for again only by the button. */
  failed?: boolean
  onLoadMore: () => void
  className?: string
}

/** Ask this far ahead of the list's end, so scrolling rarely reaches it. */
const LEAD = '240px 0px'

const scrollParent = (node: HTMLElement) => {
  let parent = node.parentElement
  while (parent && !/auto|scroll/.test(getComputedStyle(parent).overflowY))
    parent = parent.parentElement
  return parent
}

/**
 * The end of a list that loads as it is scrolled. It asks for the next page
 * shortly before it comes into view; its button does the same from the
 * keyboard, and is how a failed page is tried again. It keeps its height
 * between pages, and never drops the focus when the last page removes it.
 */
export function ScrollLoadMore({
  hasMore,
  loading,
  failed = false,
  onLoadMore,
  className,
}: ScrollLoadMoreProps) {
  const { t } = useTranslation()
  const root = useRef<HTMLDivElement>(null)
  const end = useRef<HTMLParagraphElement>(null)
  const removedFocused = useRef(false)
  const [paged, setPaged] = useState(hasMore)
  if (hasMore && !paged) setPaged(true)

  const waiting = hasMore && !loading && !failed
  useEffect(() => {
    const node = root.current
    if (!waiting || !node || typeof IntersectionObserver === 'undefined') return
    // Observing again after every page also fills an area taller than a page.
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) onLoadMore()
      },
      { root: scrollParent(node), rootMargin: LEAD },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [onLoadMore, waiting])

  const button = useCallback((node: HTMLButtonElement | null) => {
    removedFocused.current = false
    return () => {
      removedFocused.current = node === document.activeElement
    }
  }, [])
  useLayoutEffect(() => {
    if (!hasMore && removedFocused.current)
      end.current?.focus({ preventScroll: true })
  }, [hasMore])

  if (!hasMore)
    return paged ? (
      // As tall as the row it replaces, so a list read to its end stays put.
      <div className={cn('min-h-[var(--control-height-sm)]', className)}>
        <p ref={end} tabIndex={-1} className="sr-only">
          {t('common.patterns.pager.end')}
        </p>
      </div>
    ) : null
  return (
    <div
      ref={root}
      className={cn(
        'flex min-h-[var(--control-height-sm)] items-center justify-center gap-space-xs text-xs text-fg-subtle',
        className,
      )}
    >
      {failed && !loading ? (
        <span role="alert">{t('common.patterns.pager.loadMoreFailed')}</span>
      ) : null}
      <Button
        ref={button}
        type="button"
        variant="ghost"
        size="sm"
        className="text-xs"
        // Disabling the button would drop the focus that pressed it.
        aria-disabled={loading || undefined}
        aria-busy={loading || undefined}
        onClick={() => {
          if (!loading) onLoadMore()
        }}
      >
        {loading ? <Spinner size="sm" /> : null}
        {loading
          ? t('common.loading')
          : failed
            ? t('common.retry')
            : t('common.patterns.pager.loadMore')}
      </Button>
    </div>
  )
}
