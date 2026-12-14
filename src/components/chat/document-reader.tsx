import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import {
  ArrowUp,
  BookOpen,
  FileDown,
  ListTree,
  Minus,
  Plus,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTypedTranslation } from '@/locales/use-typed-translation'
import { downloadTextFile } from '@/lib/download'
import type { ReferenceChunk } from '@/utils/reference-replacer'
import {
  ActiveCitationContext,
  ChatWorkspaceContext,
  ReaderReferenceContext,
} from './chat-workspace-context'
import { EvidenceSourceDetail } from './evidence-source-detail'
import { FinalAnswer } from './answer-blocks'
import { titles } from './answer-headings'
import './document-reader.css'

interface ReaderProps {
  content: string
  headings: { index: number; level: number; title: string }[]
  references: ReferenceChunk[]
  cited: ReferenceChunk[]
  children: ReactNode
}

export function DocumentReader({
  content,
  headings,
  references,
  cited,
  children,
}: ReaderProps) {
  const { t } = useTypedTranslation('chat.aiWorkspace')
  const viewport = useRef<HTMLDivElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const sidebar = useRef<HTMLElement>(null)
  const progress = useRef<HTMLProgressElement>(null)
  const [active, setActive] = useState(-1)
  const [outline, setOutline] = useState<boolean | null>(null)
  const [zoom, setZoom] = useState(100)
  const [source, setSource] = useState<ReferenceChunk>()
  const origin = useRef<HTMLElement | null>(null)
  const inspect = useCallback((chunk: ReferenceChunk) => {
    origin.current =
      body.current?.querySelector<HTMLElement>(
        '[data-citation-chip][aria-expanded="true"]',
      ) ??
      (document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null)
    setSource(chunk)
  }, [])

  useEffect(() => {
    const scroller = viewport.current
    const article = body.current
    if (!scroller || !article) return
    let frame = 0
    const update = () => {
      frame = 0
      const total = scroller.scrollHeight - scroller.clientHeight
      if (progress.current)
        progress.current.value = total > 0 ? scroller.scrollTop / total : 1
      const edge = scroller.getBoundingClientRect().top + 64
      const targets = article.querySelectorAll<HTMLElement>(titles)
      let current = -1
      for (
        let i = 0;
        i < targets.length && targets[i].getBoundingClientRect().top <= edge;
        i++
      )
        current = i
      if (total > 0 && scroller.scrollTop >= total - 1)
        current = targets.length - 1
      setActive(current)
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }
    const observer = new ResizeObserver(schedule)
    observer.observe(article)
    observer.observe(scroller)
    scroller.addEventListener('scroll', schedule)
    schedule()
    return () => {
      observer.disconnect()
      scroller.removeEventListener('scroll', schedule)
      cancelAnimationFrame(frame)
    }
  }, [headings])
  useEffect(() => {
    if (!source) return
    sidebar.current?.focus({ preventScroll: true })
    if (sidebar.current) sidebar.current.scrollTop = 0
  }, [source])

  const narrow = () => window.matchMedia('(max-width: 55rem)').matches
  const jump = (index: number) => {
    const target = body.current?.querySelectorAll<HTMLElement>(titles)[index]
    if (narrow()) setOutline(false)
    if (target) {
      target.tabIndex = -1
      target.focus({ preventScroll: true })
      target.scrollIntoView({ behavior: 'instant', block: 'start' })
      setActive(index)
    } else {
      viewport.current?.scrollTo({ top: 0 })
      viewport.current?.focus({ preventScroll: true })
    }
  }
  function closeSource() {
    setSource(undefined)
    requestAnimationFrame(() => {
      const current = origin.current
      const destination = current?.isConnected ? current : viewport.current
      destination?.focus({ preventScroll: true })
    })
  }
  return (
    <div
      className="document-reader"
      data-outline={outline ?? 'auto'}
      data-source={Boolean(source)}
    >
      <header className="reader-head">
        <div className="reader-name">
          <BookOpen aria-hidden className="size-icon-md text-accent-fg" />
          {t('document.reader')}
        </div>
        {!!headings.length && (
          <Button
            variant="ghost"
            size="sm"
            aria-label={t('reading.outline')}
            aria-expanded={outline ?? !narrow()}
            title={t('reading.outline')}
            onClick={() => setOutline((current) => !(current ?? !narrow()))}
          >
            <ListTree className="size-icon-md" aria-hidden />
          </Button>
        )}
        <div className="reader-tools">
          <Button
            size="sm"
            variant="ghost"
            aria-label={t('document.smaller')}
            disabled={zoom <= 85}
            onClick={() => setZoom(zoom - 15)}
          >
            <Minus aria-hidden className="size-icon-sm" />
          </Button>
          <span
            aria-label={t('document.size')}
            className="text-xs text-fg-muted tabular-nums"
          >
            {zoom}%
          </span>
          <Button
            size="sm"
            variant="ghost"
            aria-label={t('document.larger')}
            disabled={zoom >= 145}
            onClick={() => setZoom(zoom + 15)}
          >
            <Plus aria-hidden className="size-icon-sm" />
          </Button>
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
        </div>
      </header>
      <progress
        ref={progress}
        aria-label={t('document.progress')}
        value={0}
        max={1}
      />
      <div className="reader-layout">
        {!!headings.length && (
          <nav className="reader-outline" aria-label={t('reading.outline')}>
            <div className="reader-caption">{t('reading.outline')}</div>
            {headings.map(({ index, level, title }, n) => (
              <button
                className="reader-entry"
                type="button"
                key={index}
                aria-current={active === index ? 'location' : undefined}
                onClick={() => jump(index)}
              >
                <span
                  aria-hidden
                  className="text-xs text-fg-subtle tabular-nums"
                >
                  {String(n + 1).padStart(2, '0')}
                </span>
                <span className={level <= 2 ? 'font-semibold' : ''}>
                  {title}
                </span>
              </button>
            ))}
          </nav>
        )}
        <ActiveCitationContext value={source}>
          <div className="reader-scroll" ref={viewport} tabIndex={-1}>
            <article className="message-parts reader-paper">
              <div
                ref={body}
                className="markdown-content prose"
                style={{ fontSize: `calc(var(--text-base) * ${zoom / 100})` }}
              >
                <ChatWorkspaceContext value={null}>
                  <ReaderReferenceContext value={inspect}>
                    <FinalAnswer value={content}>{children}</FinalAnswer>
                  </ReaderReferenceContext>
                </ChatWorkspaceContext>
              </div>
              {!!cited.length && (
                <div className="reader-citations">
                  <div className="reader-caption">{t('sources')}</div>
                  {cited.map((chunk, i) => (
                    <Button
                      key={i}
                      variant="ghost"
                      size="sm"
                      className="h-auto max-w-full whitespace-normal"
                      onClick={() => inspect(chunk)}
                    >
                      {t('sourceNumber', {
                        number: references.indexOf(chunk) + 1,
                      })}{' '}
                      · {chunk.document_name}
                    </Button>
                  ))}
                </div>
              )}
              <Button
                variant="ghost"
                size="sm"
                className="mt-space-lg"
                onClick={() => jump(-1)}
                leftIcon={<ArrowUp className="size-icon-sm" aria-hidden />}
              >
                {t('document.start')}
              </Button>
            </article>
          </div>
          {source && (
            <aside
              tabIndex={-1}
              ref={sidebar}
              className="reader-evidence"
              aria-label={t('evidence')}
            >
              <div className="reader-evidence-head">
                <span className="reader-caption">{t('evidence')}</span>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={t('close')}
                  onClick={closeSource}
                >
                  <X aria-hidden className="size-icon-md" />
                </Button>
              </div>
              <EvidenceSourceDetail
                chunk={source}
                references={references}
                cited={cited}
                onSelectChunk={inspect}
              />
            </aside>
          )}
        </ActiveCitationContext>
      </div>
    </div>
  )
}
