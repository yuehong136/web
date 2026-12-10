import { memo, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Sparkles } from 'lucide-react'
import { AppChatAnswer } from '@/components/chat/app-chat-answer'
import { cn } from '@/lib/utils'
import { extractThinkContent } from '@/utils/think-utils'
import type { ReferenceChunk } from '@/utils/reference-replacer'

interface SearchSummaryCardProps {
  summary: string
  thinking?: string
  isStreaming: boolean
  references: ReferenceChunk[]
  onViewDetail: (chunk: ReferenceChunk, allChunks: ReferenceChunk[]) => void
}

/**
 * The written summary of a search round. The card is Search's own; what it
 * holds (retrieval step, reasoning, text, citation chips, sources) is the
 * answer Home and Explore draw, at the small reading size.
 */
const SearchSummaryCard = ({
  summary,
  thinking = '',
  isStreaming,
  references,
  onViewDetail,
}: SearchSummaryCardProps) => {
  const { t } = useTranslation()
  const parsed = useMemo(() => extractThinkContent(summary), [summary])
  const empty =
    !parsed.mainContent.trim() &&
    !thinking &&
    !parsed.thinkContent &&
    parsed.retrievalStatus === 'none'

  if (empty && !isStreaming) return null

  // The summary is an AI moment: a tide accent always, the tide ring and a
  // shimmering status only while it is being written.
  return (
    <div
      data-summary-streaming={isStreaming || undefined}
      className={cn(
        'relative min-w-0 overflow-hidden rounded-radius-xl border bg-surface transition-[border-color,box-shadow] duration-(--motion-panel) motion-reduce:transition-none',
        isStreaming ? 'ai-glow' : 'border-line-subtle',
      )}
      aria-live="polite"
      aria-busy={isStreaming}
    >
      <span
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-0.5 bg-ai-tide"
      />
      <div className="p-space-base">
        <div className="mb-space-sm flex items-center gap-space-sm">
          <span className="flex size-6 shrink-0 items-center justify-center rounded-radius-md bg-ai-tide text-accent-on-solid">
            <Sparkles className="size-icon-xs" aria-hidden="true" />
          </span>
          <span className="text-sm font-semibold text-fg">
            {t('searchPage.workspace.summary')}
          </span>
          {isStreaming ? (
            <span className="min-w-0 text-shimmer truncate text-xs">
              {t('searchPage.workspace.phases.summarizing')}
            </span>
          ) : null}
        </div>

        {empty ? (
          // Nothing has arrived yet: the header already says what is going on.
          <div className="space-y-space-xs" aria-hidden="true">
            <div className="h-4 w-full animate-pulse rounded-radius-md bg-sunken motion-reduce:animate-none" />
            <div className="h-4 w-4/5 animate-pulse rounded-radius-md bg-sunken motion-reduce:animate-none" />
            <div className="h-4 w-3/5 animate-pulse rounded-radius-md bg-sunken motion-reduce:animate-none" />
          </div>
        ) : (
          <AppChatAnswer
            content={summary}
            thinking={thinking}
            references={references}
            isStreaming={isStreaming}
            density="compact"
            onViewReference={onViewDetail}
          />
        )}
      </div>
    </div>
  )
}

export default memo(SearchSummaryCard)
