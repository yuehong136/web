import { useEffect, useEffectEvent, useState } from 'react'
import { useIsLeaving } from './use-is-leaving'

/** Typing pauses this long before a search runs. */
const SEARCH_DEBOUNCE_MS = 300

/**
 * The text of a search box whose committed value lives in the address. The box
 * runs ahead of it: `commit` is called once typing pauses, and never with a
 * half-composed word.
 */
export function useSearchDraft(
  committed: string,
  commit: (text: string) => void,
) {
  // `sent` is the text this box wrote itself: when it arrives, what has been
  // typed since stays; any other change of the address (back, forward, a link)
  // replaces the text.
  const [draft, setDraft] = useState<{
    text: string
    seen: string
    sent?: string
  }>({ text: committed, seen: committed })
  if (draft.seen !== committed) {
    setDraft({
      text: draft.sent === committed ? draft.text : committed,
      seen: committed,
    })
  }
  const [composing, setComposing] = useState(false)
  const text = draft.text.trim()
  const pending = !composing && text !== committed
  const send = useEffectEvent(() => {
    setDraft((current) => ({ ...current, sent: text }))
    commit(text)
  })
  const isLeaving = useIsLeaving()
  useEffect(() => {
    if (!pending || isLeaving) return
    const timer = setTimeout(send, SEARCH_DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [pending, isLeaving, text])

  return {
    text: draft.text,
    /** What is typed is not what the results answer yet. */
    pending,
    setText: (next: string) =>
      setDraft((current) => ({ ...current, text: next })),
    setComposing,
    /** Empties the box; the caller clears the committed value with the rest. */
    reset: () => setDraft((current) => ({ text: '', seen: current.seen })),
  }
}
