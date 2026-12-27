import { useTranslation } from 'react-i18next'
import { lazyPanel } from '@/components/ui/lazy-panel'
import { Skeleton } from '@/components/ui/skeleton'
import {
  useTranscriptIds,
  useTranscriptMessage,
} from '@/lib/chat/transcript-store'
import type { SearchTranscript } from '../hooks/search-transcript'

/** The latest round where it will stand, while its view is still on the way. */
function PendingTurn({ transcript }: { transcript: SearchTranscript }) {
  const { t } = useTranslation()
  const ids = useTranscriptIds(transcript)
  const turn = useTranscriptMessage(transcript, ids.at(-1) ?? '')
  return (
    <section aria-busy="true" className="min-w-0 pb-space-lg">
      <p className="flex h-(--control-height-sm) items-center text-xs text-fg-muted">
        {t('searchPage.workspace.round', { index: ids.length })}
      </p>
      <h3 className="mt-space-xs text-xl leading-snug font-semibold wrap-anywhere whitespace-pre-wrap text-fg">
        {turn?.query}
      </h3>
      <Skeleton lines={4} className="mt-space-lg" />
    </section>
  )
}

/**
 * The rounds with their answers, passages and citations: most of the page's
 * code, and nothing of it shows before the first question. The page fetches
 * it as soon as it has settled, and when somebody starts to write one.
 */
export const SearchTurnList = lazyPanel(
  async () => ({
    default: (await import('./search-turn-list')).SearchTurnList,
  }),
  ({ transcript }) => <PendingTurn transcript={transcript} />,
)
