import {
  lazy,
  Suspense,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import {
  BookOpen,
  ArrowUp,
  ChevronDown,
  FileDown,
  ListTree,
} from 'lucide-react'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { ErrorBoundary } from '@/components/ui/error-boundary'
import type { ReferenceChunk } from '@/utils/reference-replacer'
import { Button } from '@/components/ui/button'
import { useTypedTranslation } from '@/locales/use-typed-translation'
import { downloadTextFile } from '@/lib/download'
import { titles, readOutline } from './answer-headings'
import { FinalAnswer } from './answer-blocks'
import './answer-reading.css'

const Reader = lazy(async () => ({
  default: (await import('./document-reader')).DocumentReader,
}))

export function AnswerReading({
  content,
  streaming,
  compact,
  references,
  cited,
  children,
}: {
  content: string
  streaming: boolean
  compact: boolean
  references: ReferenceChunk[]
  cited: ReferenceChunk[]
  children: ReactNode
}) {
  const { t } = useTypedTranslation('chat.aiWorkspace')
  const body = useRef<HTMLDivElement>(null)
  const [reading, setReading] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDetailsElement>(null)
  const [outline, setOutline] = useState<{
    source: string
    sections: ReturnType<typeof readOutline>
  } | null>(null)
  useEffect(() => {
    if (streaming) return
    // Wait for the final Markdown pass. Do no indexing while tokens arrive.
    const frame = requestAnimationFrame(() => {
      if (!body.current) return
      const sections = readOutline(body.current)
      setOutline(sections.length ? { source: content, sections } : null)
    })
    return () => cancelAnimationFrame(frame)
  }, [content, streaming])
  const headings =
    !streaming && outline?.source === content ? outline.sections : []
  const sections = headings.length >= 3 ? headings : null
  const readButton = (
    <Button
      ref={trigger}
      variant="ghost"
      size="sm"
      className="shrink-0 text-fg-muted"
      title={t('document.open')}
      aria-label={t('document.open')}
      onClick={() => setReading(true)}
      leftIcon={<BookOpen className="size-icon-sm" aria-hidden />}
    >
      <span className="hidden sm:inline">{t('document.open')}</span>
    </Button>
  )
  function jump(index: number) {
    // Deferred rendering may have replaced the node since indexing.
    const target = body.current?.querySelectorAll<HTMLElement>(titles)[index]
    if (!target || !menu.current) return
    menu.current.open = false
    target.tabIndex = -1
    target.focus({ preventScroll: true })
    target.scrollIntoView({ block: 'start', behavior: 'instant' })
  }
  function back() {
    if (!menu.current) return
    menu.current.open = true
    menu.current.querySelector('summary')?.focus({ preventScroll: true })
    menu.current.scrollIntoView({ block: 'start', behavior: 'instant' })
  }
  return (
    <>
      {sections && (
        <nav aria-label={t('reading.outline')} className="answer-outline">
          <details ref={menu} className="group/outline min-w-0 flex-1">
            <summary className="flex min-h-9 cursor-pointer list-none items-center gap-space-sm rounded-radius-md px-space-sm text-sm font-medium hover:bg-fill-hover focus-visible:outline-2 focus-visible:outline-line-focus">
              <ListTree
                className="size-icon-md shrink-0 text-accent-fg"
                aria-hidden
              />
              {t('reading.outline')}
              <span className="text-xs font-normal text-fg-muted">
                {t('reading.sections', { total: sections.length })}
              </span>
              <ChevronDown
                className="size-icon-sm shrink-0 text-fg-muted group-open/outline:rotate-180"
                aria-hidden
              />
            </summary>
            <ol className="grid max-h-64 list-none gap-space-2xs overflow-y-auto py-space-xs">
              {sections.map(({ index, level, title }, n) => (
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
          {readButton}
          <Button
            size="sm"
            variant="ghost"
            aria-label={t('reading.markdown')}
            title={t('reading.markdown')}
            onClick={() =>
              downloadTextFile(content, 'answer.md', 'text/markdown')
            }
          >
            <FileDown className="size-icon-md" aria-hidden />
          </Button>
        </nav>
      )}
      <div
        ref={body}
        className={
          compact
            ? 'bubble-copy-text markdown-content prose prose-sm max-w-none'
            : 'bubble-copy-text markdown-content prose max-w-none'
        }
      >
        <FinalAnswer value={streaming ? null : content}>{children}</FinalAnswer>
      </div>
      {!streaming &&
        !sections &&
        (content.length >= 240 ||
          content.includes('|') ||
          headings.length > 0) &&
        readButton}
      {reading && !streaming && (
        <Dialog open onOpenChange={setReading}>
          <DialogContent
            modal
            size="full"
            returnFocusRef={trigger}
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
      {sections && (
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
