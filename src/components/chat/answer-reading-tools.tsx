import { lazy, Suspense, type ReactNode, type RefObject } from 'react'
import {
  ArrowUp,
  BookOpen,
  ChevronDown,
  FileDown,
  ListTree,
} from 'lucide-react'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { ErrorBoundary } from '@/components/ui/error-boundary'
import { Button } from '@/components/ui/button'
import { useTypedTranslation } from '@/locales/use-typed-translation'
import { downloadTextFile } from '@/lib/download'
import type { ReferenceChunk } from '@/utils/reference-replacer'
import { titles, type Heading } from './answer-headings'
import './answer-reading-tools.css'

const Reader = lazy(async () => ({
  default: (await import('./document-reader')).DocumentReader,
}))

/** What the tools above and below a finished answer share. */
export interface ReadingToolsProps {
  content: string
  /** Headings indexed after the answer's final frame. */
  headings: Heading[]
  bodyRef: RefObject<HTMLDivElement | null>
  menuRef: RefObject<HTMLDetailsElement | null>
  /** The button that opened the reader gets the focus back. */
  triggerRef: RefObject<HTMLButtonElement | null>
  onRead: () => void
}

function ReadButton({
  triggerRef,
  onRead,
}: Pick<ReadingToolsProps, 'triggerRef' | 'onRead'>) {
  const { t } = useTypedTranslation('chat.aiWorkspace')
  return (
    <Button
      ref={triggerRef}
      variant="ghost"
      size="sm"
      className="shrink-0 text-fg-muted"
      title={t('document.open')}
      aria-label={t('document.open')}
      onClick={onRead}
      leftIcon={<BookOpen className="size-icon-sm" aria-hidden />}
    >
      <span className="hidden sm:inline">{t('document.open')}</span>
    </Button>
  )
}

/** Above an answer with three or more headings. */
export function ReadingOutline({
  content,
  headings,
  bodyRef,
  menuRef,
  triggerRef,
  onRead,
}: ReadingToolsProps) {
  const { t } = useTypedTranslation('chat.aiWorkspace')
  function jump(index: number) {
    // Deferred rendering may have replaced the node since indexing.
    const target = bodyRef.current?.querySelectorAll<HTMLElement>(titles)[index]
    if (!target || !menuRef.current) return
    menuRef.current.open = false
    target.tabIndex = -1
    target.focus({ preventScroll: true })
    target.scrollIntoView({ block: 'start', behavior: 'instant' })
  }
  return (
    <nav aria-label={t('reading.outline')} className="answer-outline">
      <details ref={menuRef} className="group/outline min-w-0 flex-1">
        <summary className="flex min-h-9 cursor-pointer list-none items-center gap-space-sm rounded-radius-md px-space-sm text-sm font-medium hover:bg-fill-hover focus-visible:outline-2 focus-visible:outline-line-focus">
          <ListTree
            className="size-icon-md shrink-0 text-accent-fg"
            aria-hidden
          />
          {t('reading.outline')}
          <span className="text-xs font-normal text-fg-muted">
            {t('reading.sections', { total: headings.length })}
          </span>
          <ChevronDown
            className="size-icon-sm shrink-0 text-fg-muted group-open/outline:rotate-180"
            aria-hidden
          />
        </summary>
        <ol className="grid max-h-64 list-none gap-space-2xs overflow-y-auto py-space-xs">
          {headings.map(({ index, level, title }, n) => (
            <li key={index}>
              <button
                type="button"
                className="flex w-full items-baseline gap-space-sm rounded-radius-md px-space-sm py-space-sm text-start text-sm hover:bg-fill-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-line-focus"
                onClick={() => jump(index)}
              >
                <span
                  aria-hidden
                  className="shrink-0 text-xs text-fg-subtle tabular-nums"
                >
                  {String(n + 1).padStart(2, '0')}
                </span>
                <span
                  className={
                    level <= 2
                      ? 'font-medium wrap-anywhere'
                      : 'wrap-anywhere text-fg-muted'
                  }
                >
                  {title}
                </span>
              </button>
            </li>
          ))}
        </ol>
      </details>
      <ReadButton triggerRef={triggerRef} onRead={onRead} />
      <Button
        size="sm"
        variant="ghost"
        aria-label={t('reading.markdown')}
        title={t('reading.markdown')}
        onClick={() => downloadTextFile(content, 'answer.md', 'text/markdown')}
      >
        <FileDown className="size-icon-md" aria-hidden />
      </Button>
    </nav>
  )
}

/** Below an answer: the way into the reader, or back to the outline. */
export function ReadingActions({
  content,
  headings,
  menuRef,
  triggerRef,
  onRead,
  reading,
  onReadingChange,
  references,
  cited,
  children,
}: ReadingToolsProps & {
  reading: boolean
  onReadingChange: (open: boolean) => void
  references: ReferenceChunk[]
  cited: ReferenceChunk[]
  /** The rendered answer, reused by the reader. */
  children: ReactNode
}) {
  const { t } = useTypedTranslation('chat.aiWorkspace')
  const outline = headings.length >= 3
  function back() {
    if (!menuRef.current) return
    menuRef.current.open = true
    menuRef.current.querySelector('summary')?.focus({ preventScroll: true })
    menuRef.current.scrollIntoView({ block: 'start', behavior: 'instant' })
  }
  return (
    <>
      {!outline &&
        (content.length >= 240 ||
          content.includes('|') ||
          headings.length > 0) && (
          <ReadButton triggerRef={triggerRef} onRead={onRead} />
        )}
      {reading && (
        <Dialog open onOpenChange={onReadingChange}>
          <DialogContent
            modal
            size="full"
            returnFocusRef={triggerRef}
            className="h-full overflow-hidden"
          >
            <DialogTitle className="sr-only">
              {t('document.reader')}
            </DialogTitle>
            <ErrorBoundary
              fallback={() => (
                <p className="p-space-xl">{t('document.fail')}</p>
              )}
            >
              <Suspense
                fallback={
                  <output className="p-space-xl">
                    {t('document.loading')}
                  </output>
                }
              >
                <Reader
                  content={content}
                  headings={headings}
                  cited={cited}
                  references={references}
                >
                  {children}
                </Reader>
              </Suspense>
            </ErrorBoundary>
          </DialogContent>
        </Dialog>
      )}
      {outline && (
        <Button
          size="sm"
          variant="ghost"
          className="text-fg-muted"
          onClick={back}
          leftIcon={<ArrowUp className="size-icon-sm" aria-hidden />}
        >
          {t('reading.back')}
        </Button>
      )}
    </>
  )
}
