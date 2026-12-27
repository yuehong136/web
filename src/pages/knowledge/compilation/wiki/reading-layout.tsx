import {
  useEffect,
  useEffectEvent,
  useRef,
  type ReactNode,
  type RefObject,
} from 'react'
import { PanelLeftOpen } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useNavigationType } from 'react-router-dom'
import {
  Inspector,
  type InspectorPanelProps,
} from '@/components/patterns/inspector'
import { Button } from '@/components/ui/button'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { useSlidingIndicator } from '@/components/ui/use-sliding-indicator'
import '@/components/ui/sliding-indicator.css'
import '@/styles/typography.css'
import { useReadingPosition, type Section } from './use-reading-position'
import './reading.css'

/**
 * A list beside the text. Where there is no room for both, the list becomes a
 * sheet behind a button that names what is being read.
 */
export function ReadingLayout({
  list,
  label,
  current,
  open,
  onOpenChange,
  inspector,
  children,
}: {
  list: ReactNode
  /** Names the list, for the button and the sheet. */
  label: string
  /** The page being read. */
  current?: string
  open: boolean
  onOpenChange: (open: boolean) => void
  /** What opens beside the text. */
  inspector: InspectorPanelProps
  children: ReactNode
}) {
  const sheet = useRef<HTMLDivElement>(null)
  return (
    <Inspector {...inspector}>
      <div className="wiki">
        <div className="wiki-list">{list}</div>
        <div className="wiki-main">
          <div className="wiki-bar">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-expanded={open}
              aria-haspopup="dialog"
              onClick={() => onOpenChange(true)}
            >
              <PanelLeftOpen aria-hidden className="size-icon-sm" />
              {label}
            </Button>
            {current && (
              <span aria-hidden className="min-w-0 truncate text-fg-muted">
                {current}
              </span>
            )}
          </div>
          {children}
        </div>
        <Sheet open={open} onOpenChange={onOpenChange}>
          <SheetContent
            side="left"
            className="flex flex-col gap-0 p-0"
            // At the search field a phone would cover the list with its keyboard.
            initialFocus={() =>
              sheet.current?.querySelector<HTMLElement>(
                '[aria-current="page"]',
              ) ?? true
            }
          >
            <SheetTitle className="shrink-0 px-space-md pt-space-md text-base">
              {label}
            </SheetTitle>
            <SheetDescription className="sr-only">{current}</SheetDescription>
            <div ref={sheet} className="min-h-0 flex-1">
              {list}
            </div>
          </SheetContent>
        </Sheet>
      </div>
    </Inspector>
  )
}

/**
 * One page of text in its own scroll area, with an outline where there is
 * room. Mount another one (a new `key`) for another page.
 */
export function ReadingPage({
  title,
  tools,
  summary,
  children,
  footer,
}: {
  title: string
  /** Actions at the end of the title. */
  tools: ReactNode
  /** What the text rests on, under the title. */
  summary: ReactNode
  children: ReactNode
  footer?: ReactNode
}) {
  const scroller = useRef<HTMLDivElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const { sections, current, jump } = useReadingPosition(scroller, body)
  useFocusOnNewPage(heading)
  return (
    <div
      ref={scroller}
      data-scroll-root="wiki-page"
      className="wiki-scroll scroll-area"
    >
      <div className="wiki-page">
        <article className="wiki-article">
          <header className="wiki-head">
            <div className="wiki-title">
              <h2 ref={heading} tabIndex={-1}>
                {title}
              </h2>
              <div className="flex shrink-0 items-center gap-space-2xs">
                {tools}
              </div>
            </div>
            {summary}
          </header>
          <div ref={body} className="markdown-content prose wiki-text">
            {children}
          </div>
          {footer}
        </article>
        {sections.length > 1 && (
          <Outline sections={sections} current={current} onJump={jump} />
        )}
      </div>
    </div>
  )
}

/** The place of a page that is still being read. */
export function ReadingPending() {
  const { t } = useTranslation()
  return (
    <div className="wiki-scroll">
      <output className="wiki-page">
        <span className="sr-only">{t('knowledge.common.loading')}</span>
        <span className="wiki-article block space-y-space-lg">
          <Skeleton className="h-8 w-2/3" />
          <Skeleton lines={8} />
        </span>
      </output>
    </div>
  )
}

/** The link that led here went with the old page: reading goes on at the title. */
function useFocusOnNewPage(heading: RefObject<HTMLElement | null>) {
  const arrival = useNavigationType()
  const focus = useEffectEvent(() => {
    if (arrival === 'PUSH' && document.activeElement === document.body)
      heading.current?.focus({ preventScroll: true })
  })
  useEffect(() => focus(), [])
}

function Outline({
  sections,
  current,
  onJump,
}: {
  sections: Section[]
  current: number
  onJump: (index: number) => void
}) {
  const { t } = useTranslation()
  const marker = useSlidingIndicator<HTMLSpanElement>('[aria-current]')
  const top = Math.min(...sections.map(({ level }) => level))
  return (
    <nav
      aria-label={t('knowledge.compilation.onThisPage')}
      className="wiki-outline"
    >
      <p>{t('knowledge.compilation.onThisPage')}</p>
      <div>
        {sections.map(({ index, level, title }) => (
          <button
            key={index}
            type="button"
            data-level={Math.min(level - top, 2)}
            aria-current={index === current ? 'location' : undefined}
            title={title}
            onClick={() => onJump(index)}
          >
            {title}
          </button>
        ))}
        <span
          ref={marker}
          hidden
          aria-hidden
          className="sliding-indicator wiki-outline-marker"
        />
      </div>
    </nav>
  )
}
