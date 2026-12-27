import {
  useEffect,
  useState,
  type MouseEventHandler,
  type ReactNode,
} from 'react'
import { Link } from 'react-router-dom'
import { ChevronLeft } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import './phone-head.css'

/** The way up from a page: a route, or a handler that may ask first. */
export interface PageBack {
  /** The arrow's name: "Back to Handbook". */
  label: string
  to?: string
  onSelect?: MouseEventHandler<HTMLElement>
}

/**
 * The page h1 on one line. When it is cut short, tapping it shows the whole
 * title; a tooltip would never open on a touch screen.
 */
export function TruncatedTitle({
  children,
  context,
}: {
  children: ReactNode
  context?: ReactNode
}) {
  const [text, setText] = useState<HTMLElement | null>(null)
  const [clipped, setClipped] = useState(false)
  useEffect(() => {
    if (!text || typeof ResizeObserver === 'undefined') return
    // Observing reports the current size too, so a new title is measured again.
    const observer = new ResizeObserver(() =>
      setClipped(text.scrollWidth > text.clientWidth),
    )
    observer.observe(text)
    return () => observer.disconnect()
  }, [text, children])
  const look = 'block w-full truncate'
  return (
    <h1 className="min-w-0 text-base font-semibold tracking-tight text-fg">
      {clipped ? (
        <Popover>
          <PopoverTrigger
            ref={setText}
            data-title-text
            className={`${look} rounded-radius-sm text-left focus-ring`}
          >
            {children}
          </PopoverTrigger>
          <PopoverContent
            align="start"
            className="w-auto text-sm font-normal wrap-anywhere"
          >
            {context ? (
              <p className="mb-space-2xs text-xs text-fg-muted">{context}</p>
            ) : null}
            <p className="font-medium">{children}</p>
          </PopoverContent>
        </Popover>
      ) : (
        <span ref={setText} data-title-text className={look}>
          {children}
        </span>
      )}
    </h1>
  )
}

export function BackButton({ back }: { back: PageBack }) {
  const props = {
    variant: 'ghost',
    size: 'icon',
    className: 'phone-head-back size-11',
    'aria-label': back.label,
  } as const
  const icon = <ChevronLeft className="size-icon-lg" aria-hidden="true" />
  return back.to ? (
    <Button {...props} asChild>
      <Link to={back.to} onClick={back.onSelect}>
        {icon}
      </Link>
    </Button>
  ) : (
    <Button {...props} type="button" onClick={back.onSelect}>
      {icon}
    </Button>
  )
}

/**
 * A page head on a phone: back, then the title under a small line that says
 * what it belongs to (or what its save state is), then the actions. Always
 * one row high.
 */
export function PhoneTitleRow({
  title,
  back,
  context,
  status,
  after,
  actions,
}: {
  title: ReactNode
  back?: PageBack
  context?: ReactNode
  status?: ReactNode
  /** Kept in full after the title, e.g. its count. */
  after?: ReactNode
  actions?: ReactNode
}) {
  return (
    <>
      {back ? <BackButton back={back} /> : null}
      <div className="flex min-w-0 flex-1 flex-col justify-center">
        {status !== undefined ? (
          <output aria-live="polite" className="block truncate text-xs">
            {status}
          </output>
        ) : null}
        {!status && context ? (
          <p className="truncate text-xs text-fg-muted">{context}</p>
        ) : null}
        <div className="flex min-w-0 items-center gap-space-xs">
          <TruncatedTitle context={context}>{title}</TruncatedTitle>
          {after}
        </div>
      </div>
      {actions}
    </>
  )
}
