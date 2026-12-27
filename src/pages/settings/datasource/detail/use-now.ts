import { useEffect, useState } from 'react'

/** The current time for "5 minutes ago" and "in 20 minutes", kept fresh. */
export function useNow(interval = 15_000): number {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), interval)
    return () => window.clearInterval(timer)
  }, [interval])
  return now
}
