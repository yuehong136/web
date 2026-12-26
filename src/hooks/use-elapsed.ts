import { useEffect, useState } from 'react'

/** 0:42, 3:07, 1:02:09. The start comes from the server's clock, which can be ahead. */
export function formatElapsed(milliseconds: number) {
  const total = Math.max(0, Math.floor(milliseconds / 1000))
  const two = (value: number) => String(value).padStart(2, '0')
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor(total / 60) % 60
  return hours
    ? [hours, two(minutes), two(total % 60)].join(':')
    : [minutes, two(total % 60)].join(':')
}

/** Time since `start` (epoch milliseconds), counting on while mounted. */
export function useElapsed(start: number) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  return formatElapsed(now - start)
}
