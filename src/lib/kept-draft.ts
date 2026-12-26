import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { requestOwner } from '@/lib/request-identity'
import { useAuthStore } from '@/stores/auth'

/**
 * A draft that belongs to the visit, not to the mounted page: leaving only
 * stops watching it, an upload or a submission under way goes on writing to it,
 * and coming back finds everything in place.
 *
 * It belongs to one person in one tenant and ends before their change of
 * identity returns, so A, B, A brings nothing back. It stays in memory: nothing
 * goes to localStorage, sessionStorage or the Query cache.
 *
 * `start` makes a new draft, for the picture the address brings along if there
 * is one, and is given the draft it takes the place of.
 */
export function createKeptDraft<T>(
  start: (picture: string | null, replaced?: T) => T,
) {
  let kept: { draft: T; entries: Set<string> } | undefined

  const clear = () => {
    kept = undefined
  }
  useAuthStore.subscribe((next, previous) => {
    if (requestOwner(next) !== requestOwner(previous)) clear()
  })

  function open(picture: string | null, entry: string) {
    if (!kept) kept = { draft: start(picture), entries: new Set() }
    // An entry of the history brings its picture once. Going back to it later
    // is coming back, not another arrival.
    else if (picture && !kept.entries.has(entry))
      kept.draft = start(picture, kept.draft)
    kept.entries.add(entry)
    return kept.draft
  }

  return {
    /** The draft to show. One page at a time, for as long as it is mounted. */
    use: (picture: string | null): T => {
      const { key } = useLocation()
      const [draft] = useState(() => open(picture, key))
      useEffect(() => {
        kept?.entries.add(key)
      }, [key])
      return draft
    },
    clear,
  }
}
