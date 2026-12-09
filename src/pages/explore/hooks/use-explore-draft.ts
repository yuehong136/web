import { useCallback, useState } from 'react'
import { useStore } from 'zustand'
import { createStore, type StoreApi } from 'zustand/vanilla'

export type ExploreDraft = StoreApi<string>

/**
 * The text in Explore's composer, kept outside the page's state. A key press
 * then renders the composer and not the page: a page render hands the sidebar
 * to the shell again, which makes React look through the whole thread for
 * readers of the shell's navigation, on every key.
 */
export function useExploreDraft() {
  const [draft] = useState(() => createStore<string>(() => ''))
  const setText = useCallback(
    (text: string) => draft.setState(text, true),
    [draft],
  )
  return { draft, setText }
}

/** For the composer: the only reader that follows the text. */
export const useExploreDraftText = (draft: ExploreDraft) => useStore(draft)
