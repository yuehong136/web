import { useSyncExternalStore, type ReactNode } from 'react'
import {
  cn,
  formatRelativeTime,
  formatTimestampCompact,
  formatTimestampDetailed,
} from '@/lib/utils'
import { getCurrentLanguage, productLocaleRuntime } from '@/locales/i18n'

const FORMATS = {
  relative: formatRelativeTime,
  compact: formatTimestampCompact,
  detailed: formatTimestampDetailed,
}

export type ListTimeFormat = keyof typeof FORMATS

/** What the date helpers accept, up to 2100. Zero is "never", not 1970. */
const isTime = (value: number) => value > 0 && value <= 4_102_444_800_000

// One clock for every list on the page, so "just now" does not outlive its minute.
const MINUTE = 60_000
const clockListeners = new Set<() => void>()
let clock: ReturnType<typeof setInterval> | undefined

/** The date helpers read the locale runtime, committed after i18next switches. */
const subscribe = (listener: () => void) => {
  const unsubscribe = productLocaleRuntime.subscribe(listener)
  clockListeners.add(listener)
  clock ??= setInterval(
    () => clockListeners.forEach((notify) => notify()),
    MINUTE,
  )
  return () => {
    unsubscribe()
    clockListeners.delete(listener)
    if (clockListeners.size > 0) return
    clearInterval(clock)
    clock = undefined
  }
}
const snapshot = () =>
  `${getCurrentLanguage()} ${Math.floor(Date.now() / MINUTE)}`

/**
 * A moment in a list: how long ago it was, on one line, with the exact time in
 * its title. Where the moment itself matters (logs), pass `compact`.
 */
export function ListTime({
  value,
  format = 'relative',
  fallback = null,
  className,
}: {
  /** Epoch milliseconds. */
  value: number | null | undefined
  format?: ListTimeFormat
  /** Shown while there is no usable time. */
  fallback?: ReactNode
  className?: string
}) {
  useSyncExternalStore(subscribe, snapshot, snapshot)
  if (typeof value !== 'number' || !isTime(value)) return <>{fallback}</>
  return (
    <time
      // Above a card's stretched name button, so hovering shows the title.
      className={cn('relative z-10 truncate', className)}
      dateTime={new Date(value).toISOString()}
      title={formatTimestampDetailed(value)}
    >
      {FORMATS[format](value)}
    </time>
  )
}
