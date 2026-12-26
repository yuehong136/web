import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { CloudAlert, CloudCheck, CloudUpload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { cn, formatTimestampCompact } from '@/lib/utils'
import { useAgentDraft, type DraftPhase } from '../draft'

const ICONS: Record<DraftPhase, ReactNode> = {
  saved: <CloudCheck aria-hidden />,
  unsaved: <CloudUpload aria-hidden />,
  saving: <Spinner size="sm" />,
  failed: <CloudAlert aria-hidden />,
}

/**
 * Whether the server has what is on the canvas. It reads the draft itself, so
 * the page does not render when an edit or a save changes the answer.
 */
export function SaveStatus({
  updatedAt,
  compact = false,
  onRetry,
}: {
  /** When the canvas was last saved before it was opened. */
  updatedAt?: number
  /** Only the word, for a small space that has the time beside it. */
  compact?: boolean
  /** Only the status that offers it announces a failure. */
  onRetry?: () => void
}) {
  const { t } = useTranslation()
  const phase = useAgentDraft((state) => state.phase)
  const savedAt = useAgentDraft((state) => state.savedAt) ?? updatedAt
  const failed = phase === 'failed'
  const text =
    phase === 'saved' && savedAt && !compact
      ? t('agent.editor.saveState.savedAt', {
          time: formatTimestampCompact(savedAt),
        })
      : t(`agent.editor.saveState.${phase}`)

  return (
    <span
      data-save-state={phase}
      tabIndex={onRetry && -1}
      className={cn(
        'inline-flex min-w-0 items-center gap-space-xs outline-hidden [&>svg]:size-icon-sm [&>svg]:shrink-0',
        failed && 'text-danger-fg',
      )}
    >
      {!compact && ICONS[phase]}
      {/* Only a failure interrupts: the other states change with every edit. */}
      <span key={String(failed)} role={failed && onRetry ? 'alert' : undefined}>
        {text}
      </span>
      {failed && onRetry ? (
        <Button
          variant="link"
          className="-my-space-xs min-h-0 border-0 px-space-xs py-space-xs"
          onClick={(event) => {
            // The button goes away while it saves; the focus stays here.
            event.currentTarget.parentElement?.focus()
            onRetry()
          }}
        >
          {t('agent.editor.saveState.retry')}
        </Button>
      ) : null}
    </span>
  )
}
