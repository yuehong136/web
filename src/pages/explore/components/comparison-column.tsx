import { memo } from 'react'
import { ArrowUpRight, Copy, RotateCcw, Square } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ChatBubbleLoading } from '@/components/chat/ChatBubbleLoading'
import { Button } from '@/components/ui/button'
import { Tooltip } from '@/components/ui/tooltip'
import { copyToClipboardWithFeedback } from '@/lib/clipboard'
import { isRunTerminal } from '@/lib/streaming'
import { ExploreChatAnswer } from '@/pages/explore/components/explore-chat-answer'
import { ExploreRunNotice } from '@/pages/explore/components/explore-run-notice'
import type { ComparisonAnswer } from '@/pages/explore/hooks/model-comparison'

interface ComparisonColumnProps {
  answer?: ComparisonAnswer
  branch: string
  index: number
  turn: number
  latest: boolean
  available: boolean
  stop: (index: number) => void
  replay: (index: number, turn: number) => void
  onContinue?: (index: number) => void
}

export const ComparisonColumn = memo(function ComparisonColumn({
  answer,
  branch,
  index,
  turn,
  latest,
  available,
  stop,
  replay,
  onContinue,
}: ComparisonColumnProps) {
  const { t } = useTranslation()
  if (!answer)
    return (
      <p className="py-space-base text-center text-sm text-fg-subtle">
        {t('explore.comparison.skipped')}
      </p>
    )
  const { column, phase, output, saved } = answer
  const running = !isRunTerminal(phase)
  const showSaved = saved && !running && phase !== 'completed'
  const waiting = running && !output.content && !output.thinking
  const retry = latest && available ? () => replay(index, turn) : undefined
  const { label } = column.model
  return (
    <article
      aria-label={label}
      data-comparison-answer={phase}
      className="min-w-0 text-fg"
    >
      {waiting ? (
        <ChatBubbleLoading />
      ) : (
        <ExploreChatAnswer
          content={output.content}
          thinking={output.thinking}
          messageId={output.id}
          references={output.references}
          isStreaming={running}
          runPhase={showSaved ? 'completed' : phase}
          identity={column.branch !== branch ? column.model : undefined}
        />
      )}
      {showSaved && (
        <p className="mt-space-sm text-xs text-fg-muted">
          {t('explore.comparison.restore')}
        </p>
      )}
      {!running && phase !== 'completed' && (
        <div className="mt-space-sm">
          <ExploreRunNotice phase={phase} onRetry={retry} />
        </div>
      )}
      <div className="mt-space-sm flex flex-wrap items-center gap-space-xs">
        {running ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => stop(index)}
          >
            <Square className="size-3 fill-current" aria-hidden />
            {t('explore.sender.stop')}
          </Button>
        ) : (
          <>
            {!!output.content && (
              <Tooltip asChild content={t('common.copy')}>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t('common.copy')}
                  onClick={() =>
                    void copyToClipboardWithFeedback(
                      output.content,
                      t('explore.toast.copied'),
                      t('explore.toast.copyFailed'),
                    )
                  }
                >
                  <Copy aria-hidden />
                </Button>
              </Tooltip>
            )}
            {phase === 'completed' && retry && (
              <Button type="button" size="sm" variant="ghost" onClick={retry}>
                <RotateCcw aria-hidden />
                {t('explore.comparison.regenerate')}
              </Button>
            )}
            {saved && latest && available && onContinue && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="text-accent-fg"
                onClick={() => onContinue(index)}
              >
                {t('explore.comparison.continue')}
                <ArrowUpRight aria-hidden />
              </Button>
            )}
          </>
        )}
      </div>
    </article>
  )
})
