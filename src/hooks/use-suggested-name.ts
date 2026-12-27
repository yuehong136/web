import { useRef, useState } from 'react'

/**
 * A name field that a chosen file fills in. What somebody typed is never
 * replaced; a name that came from the previous file is.
 */
export function useSuggestedName(initial = '') {
  const [{ name }, setState] = useState({ name: initial, suggested: '' })
  const latest = useRef(0)
  return {
    name,
    setName: (next: string) => setState((state) => ({ ...state, name: next })),
    /** A name still being read from a file gives way to a later choice. */
    suggest: (next: string | Promise<string>) => {
      const turn = ++latest.current
      const take = (suggested: string) => {
        if (turn !== latest.current) return
        setState((state) => ({
          name:
            !state.name.trim() || state.name === state.suggested
              ? suggested
              : state.name,
          suggested,
        }))
      }
      if (typeof next === 'string') take(next)
      else void next.then(take, () => take(''))
    },
  }
}
