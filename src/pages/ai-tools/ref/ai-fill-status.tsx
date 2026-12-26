import { useTranslation } from 'react-i18next'
import { Sparkles, Undo2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { FillOutcome } from './merge-ai-fields'

const ENTER =
  'animate-in fade-in-0 duration-(--motion-menu) ease-(--ease-out) motion-reduce:animate-none'

interface AIFillStatusProps {
  /** Fields the running answer is about, or null when AI is not at work. */
  filling: number | null
  /** What the last fill did, as the form stands now. */
  outcome: FillOutcome | null
  /** What happened to a fill that left nothing behind. */
  notice: 'stopped' | 'undone' | 'outcomeNone' | null
  onUndo: () => void
}

/** The one line about AI on this page: at work, or what it changed. */
export function AIFillStatus({
  filling,
  outcome,
  notice,
  onUndo,
}: AIFillStatusProps) {
  const { t } = useTranslation()
  const running = filling !== null
  const parts = outcome
    ? [
        outcome.filled > 0 &&
          t('aiTools.autoFill.fill.outcomeFilled', { count: outcome.filled }),
        outcome.differ > 0 &&
          t('aiTools.autoFill.fill.outcomeDiffer', { count: outcome.differ }),
      ].filter(Boolean)
    : []
  const text =
    parts.join(t('aiTools.autoFill.fill.outcomeJoin')) ||
    (notice && t(`aiTools.autoFill.fill.${notice}`))
  // Correcting what AI filled in empties the line, but must not move the form.
  const shown = running || outcome !== null || notice !== null

  return (
    <div
      className={
        shown ? 'flex min-h-[var(--control-height-sm)] items-center' : 'sr-only'
      }
    >
      <output
        aria-live="polite"
        data-ai-filling={running || undefined}
        className="flex min-w-0 items-center gap-space-xs text-sm"
      >
        {running ? (
          <>
            <Sparkles
              aria-hidden="true"
              className="size-icon-sm shrink-0 text-ai-to"
            />
            <span className="text-shimmer">
              {t('aiTools.autoFill.fill.aiFilling', { count: filling })}
            </span>
          </>
        ) : text ? (
          <span className={`text-fg ${ENTER}`}>{text}</span>
        ) : null}
      </output>
      {!running && parts.length > 0 ? (
        <Button
          variant="ghost"
          size="sm"
          className={`ml-space-xs shrink-0 ${ENTER}`}
          onClick={onUndo}
        >
          <Undo2 aria-hidden="true" />
          {t('aiTools.autoFill.fill.undo')}
        </Button>
      ) : null}
    </div>
  )
}
