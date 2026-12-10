import { useCallback, useState } from 'react'
import { useStore } from 'zustand'
import { createStore, type StoreApi } from 'zustand/vanilla'

export type ChatDraft = StoreApi<string>

export const createChatDraft = (text = ''): ChatDraft =>
  createStore<string>(() => text)

/**
 * The text in a composer, kept outside the state of the page that owns the
 * conversation. A key press then renders the composer and nothing above it:
 * a page that holds the draft renders itself, and with it the thread, on
 * every key.
 */
export function useChatDraft() {
  const [draft] = useState(() => createChatDraft())
  const setText = useCallback(
    (text: string) => draft.setState(text, true),
    [draft],
  )
  return { draft, setText }
}

/** For the composer: the only reader that follows the text. */
export const useChatDraftText = (draft: ChatDraft) => useStore(draft)
