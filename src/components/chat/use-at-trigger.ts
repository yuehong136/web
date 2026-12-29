import { useRef, useState, type RefObject } from 'react'
import type { ChatComposerRef } from '@/components/chat/chat-composer'

/** What stands before the @ of an address or a link. Chinese has no spaces
 * between words, so any other character may come before one that is meant. */
const ADDRESS = /[\w.%+/@-]/

/**
 * A picker that a typed @ opens, or its button. The @ is pending only until
 * the picker closes or commits a choice.
 */
export function useAtTrigger(
  composer: RefObject<ChatComposerRef | null>,
  locked: boolean,
) {
  const [opened, setOpened] = useState<'typed' | 'pressed' | null>(null)
  const marker = useRef<{ draft: string; position: number } | null>(null)
  const returnToDraft = useRef(false)
  const caret = useRef<number | null>(null)
  if (locked && opened) setOpened(null)

  function setOpen(next: boolean) {
    marker.current = null
    if (next) {
      returnToDraft.current = false
      caret.current = null
    }
    setOpened(next && !locked ? 'pressed' : null)
  }

  function handleInputChange(next: string, previous: string, cursor: number) {
    const position = cursor - 1
    if (
      locked ||
      next === previous ||
      next[position] !== '@' ||
      // Backspacing the letter after a literal @ must not open a picker.
      (next.length <= previous.length && previous[position] === '@') ||
      (position > 0 && ADDRESS.test(next[position - 1])) ||
      // Accept inserting @ or replacing a selection, not pasting a sentence.
      !previous.startsWith(next.slice(0, position)) ||
      !previous.endsWith(next.slice(cursor)) ||
      previous.length < next.length - 1
    )
      return
    marker.current = { draft: next, position }
    returnToDraft.current = true
    caret.current = cursor
    setOpened('typed')
  }

  function removeAtSymbol(value: string) {
    returnToDraft.current = true
    const active = marker.current
    marker.current = null
    if (!active || active.draft !== value) return value
    caret.current = active.position
    return value.slice(0, active.position) + value.slice(active.position + 1)
  }

  function finalFocus() {
    const input = composer.current?.inputElement
    if (!returnToDraft.current || !input) return true
    if (caret.current !== null)
      input.setSelectionRange(caret.current, caret.current)
    return input
  }

  return {
    open: opened !== null && !locked,
    /** Opened by an @ in the draft: one choice finishes it. */
    typed: opened === 'typed',
    setOpen,
    handleInputChange,
    removeAtSymbol,
    finalFocus,
  }
}

export type AtTrigger = ReturnType<typeof useAtTrigger>
