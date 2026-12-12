import { memo } from 'react'
import {
  AppChatAnswer,
  type AppChatAnswerProps,
} from '@/components/chat/app-chat-answer'
import type { ReferenceChunk } from '@/utils/reference-replacer'

interface SearchSummaryCardProps {
  messageId: string
  summary: string
  thinking?: string
  phase: NonNullable<AppChatAnswerProps['runPhase']>
  references: ReferenceChunk[]
  onViewDetail: AppChatAnswerProps['onViewReference']
}

// The round tabs already identify the summary and live phase.
const SearchSummaryCard = ({
  messageId,
  summary,
  thinking = '',
  phase,
  references,
  onViewDetail,
}: SearchSummaryCardProps) => {
  const isStreaming = phase === 'running'
  return (
    <div
      data-summary-streaming={isStreaming || undefined}
      className="min-w-0 pt-space-sm"
      aria-live="polite"
      aria-busy={isStreaming}
    >
      <AppChatAnswer
        messageId={messageId}
        content={summary}
        thinking={thinking}
        references={references}
        isStreaming={isStreaming}
        runPhase={phase}
        onViewReference={onViewDetail}
      />
    </div>
  )
}

export default memo(SearchSummaryCard)
