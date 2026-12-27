/**
 * 团队模块共享工具函数
 */
import { parseServerDate } from '@/lib/server-date'

/** How far the reader's clock and the server's may lie apart. */
const CLOCK_SKEW = 5 * 60_000

/**
 * When a member or team last changed. The seconds are counted from the date to
 * the server's own clock, but nearly every date is in UTC. The few written by
 * that clock, after a password change for one, lie ahead when read as UTC:
 * only for those are the seconds right.
 */
export function teamTime({
  update_date: date,
  delta_seconds: seconds,
}: {
  update_date?: string
  delta_seconds?: number
}): number {
  const at = parseServerDate(date)
  const now = Date.now()
  return at - now < CLOCK_SKEW || seconds === undefined
    ? at
    : now - seconds * 1000
}
