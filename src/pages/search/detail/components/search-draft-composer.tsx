import { useCallback } from 'react'
import { useChatDraftText, type ChatDraft } from '@/lib/chat/draft-store'
import SearchComposer, { type SearchComposerProps } from './search-composer'

/**
 * The search composer on the page's draft. It alone follows the text, so a
 * key press renders the composer and neither the page nor its rounds.
 */
export function SearchDraftComposer({
  draft,
  ...composer
}: Omit<SearchComposerProps, 'value' | 'onValueChange'> & {
  draft: ChatDraft
}) {
  const value = useChatDraftText(draft)
  const change = useCallback(
    (text: string) => draft.setState(text, true),
    [draft],
  )
  return <SearchComposer {...composer} value={value} onValueChange={change} />
}
