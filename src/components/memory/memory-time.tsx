import { useTranslation } from 'react-i18next'
import { formatDate, formatRelativeTime } from '@/lib/utils'

// Message rows carry the server's own clock without a zone, and no endpoint
// names that zone. The shipped deployment runs on this one (docker/.env, TZ).
const SERVER_ZONE = '+08:00'
const ZONED = /T.*(?:Z|[+-]\d{2}:?\d{2})$/i

/** Epoch milliseconds, or null for what is not a time. */
export function parseMemoryTime(value?: string | null): number | null {
  const text = value?.trim().replace(' ', 'T')
  if (!text) return null
  const local = text.includes('T') ? text : `${text}T00:00:00`
  const time = Date.parse(ZONED.test(text) ? text : local + SERVER_ZONE)
  return Number.isNaN(time) ? null : time
}

/** What cannot be a past moment is shown as it came rather than guessed at. */
function describe(value: string, full: boolean) {
  const time = parseMemoryTime(value)
  const age = time === null ? -Infinity : Date.now() - time
  if (time === null || age < -60_000) return { text: value }
  const exact = formatDate(time)
  const text = full ? exact : formatRelativeTime(time)
  return {
    text,
    title: text === exact ? undefined : exact,
    dateTime: new Date(time).toISOString(),
  }
}

/**
 * A time from the memory API in the reader's language and zone: how long ago
 * in a list, with the full time on hover, or the full time with `full`.
 */
export function MemoryTime({
  value,
  full = false,
  className,
}: {
  value?: string | null
  full?: boolean
  className?: string
}) {
  // Formats with the interface language, so follow a switch.
  useTranslation()
  if (!value || value === 'None') return null
  const { text, title, dateTime } = describe(value, full)
  return (
    <time className={className} dateTime={dateTime} title={title}>
      {text}
    </time>
  )
}
