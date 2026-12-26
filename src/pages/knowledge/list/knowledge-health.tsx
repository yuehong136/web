import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { cn } from '@/lib/utils'
import { getParsingHealth } from './utils'
import { knowledgePaths } from './use-knowledge-list-page'
import type { KnowledgeListItem } from './types'
import './knowledge-health.css'

const LINK =
  'relative z-10 rounded-radius-sm whitespace-nowrap underline-offset-2 focus-ring hover:underline'

/**
 * How far a base's documents have been read, while some are being read or
 * could not be. The counts lead to exactly those documents.
 */
export function KnowledgeHealth({
  knowledgeBase,
  compact = false,
}: {
  knowledgeBase: KnowledgeListItem
  /** One line for a list row. */
  compact?: boolean
}) {
  const { t } = useTranslation()
  const health = getParsingHealth(knowledgeBase)
  if (!health) return null
  const { done, running, failed, waiting, total } = health
  const documents = knowledgePaths.documents(knowledgeBase.id)
  const parts = [
    ['done', done],
    ['running', running],
    ['failed', failed],
    ['waiting', waiting],
  ] as const
  const bar = (
    <span aria-hidden="true" className="knowledge-health-bar">
      {parts.map(([part, count]) =>
        count ? (
          <span key={part} data-part={part} style={{ flexGrow: count }} />
        ) : null,
      )}
    </span>
  )
  const counts = (
    <span className="flex min-w-0 items-center gap-space-sm text-xs font-medium tabular-nums">
      <span className="sr-only">
        {t('knowledge.list.health.summary', { done, total })}
      </span>
      {running ? (
        <Link
          to={`${documents}?status=1`}
          aria-label={t('knowledge.list.health.openRunning', {
            count: running,
            name: knowledgeBase.name,
          })}
          className={cn(LINK, 'text-info-fg')}
        >
          <span className="text-shimmer">
            {t('knowledge.list.health.running', { count: running })}
          </span>
        </Link>
      ) : null}
      {failed ? (
        <Link
          to={`${documents}?status=4`}
          aria-label={t('knowledge.list.health.openFailed', {
            count: failed,
            name: knowledgeBase.name,
          })}
          className={cn(LINK, 'text-danger-fg')}
        >
          {t('knowledge.list.health.failed', { count: failed })}
        </Link>
      ) : null}
    </span>
  )
  if (compact)
    return (
      <div className="knowledge-health" data-compact>
        {bar}
        {counts}
      </div>
    )
  return (
    <div className="knowledge-health">
      <div className="flex items-center justify-between gap-space-sm">
        {counts}
        <span
          aria-hidden="true"
          className="text-xs text-fg-subtle tabular-nums"
        >
          {done} / {total}
        </span>
      </div>
      {bar}
    </div>
  )
}
