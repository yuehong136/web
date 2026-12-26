import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Plus } from 'lucide-react'
import {
  AppScene,
  PageEmptyState,
  PageErrorState,
  PageLoadingState,
} from '@/components/patterns'
import { ScrollLoadMore } from '@/components/patterns/scroll-load-more'
import { StatusDot } from '@/components/patterns/status-dot'
import { Button } from '@/components/ui/button'
import type { useRunList } from '@/hooks/use-run-target'
import { cn, formatRelativeTime } from '@/lib/utils'
import { runPath } from '../run-path'
import { RUN_STATUS } from '../run-copy'

interface RunListProps {
  agentId: string
  runId?: string
  query: ReturnType<typeof useRunList>
  onNavigate?: () => void
}

/** This person's runs of the agent, the latest first. */
export function RunList({ agentId, runId, query, onNavigate }: RunListProps) {
  const { t } = useTranslation()
  const runs = query.data?.pages.flatMap((page) => page.runs) ?? []
  return (
    <div className="flex h-full min-h-0 flex-col gap-space-sm p-space-sm">
      <Button
        asChild
        variant="ghost"
        className={cn(
          'w-full justify-start gap-space-sm px-space-sm text-sm',
          !runId &&
            'bg-accent-soft text-accent-fg hover:bg-accent-soft hover:text-accent-fg',
        )}
      >
        <Link
          to={runPath(agentId)}
          aria-current={runId ? undefined : 'page'}
          onClick={onNavigate}
        >
          <Plus className="size-icon-sm" />
          {t('runs.list.new')}
        </Link>
      </Button>
      {/* On a small screen the sheet around it has the same title. */}
      <h2 className="hidden px-space-sm pt-space-sm text-xs font-medium text-fg-subtle md:block">
        {t('runs.list.title')}
      </h2>
      <nav
        className="scroll-area min-h-0 flex-1 overflow-y-auto"
        aria-label={t('runs.list.title')}
        aria-busy={query.isPending}
      >
        <ul className="flex flex-col gap-space-2xs">
          {runs.map((run) => {
            const status = RUN_STATUS[run.status]
            const selected = run.id === runId
            return (
              <li key={run.id}>
                <Link
                  to={runPath(agentId, run.id)}
                  aria-current={selected ? 'page' : undefined}
                  onClick={onNavigate}
                  className={cn(
                    'flex flex-col gap-space-2xs rounded-radius-md px-space-sm py-space-sm outline-hidden transition-colors focus-visible:ring-2 focus-visible:ring-line-focus focus-visible:ring-inset motion-reduce:transition-none',
                    selected
                      ? 'bg-accent-soft text-accent-fg'
                      : 'text-fg hover:bg-sunken',
                  )}
                >
                  <span className="truncate text-sm">
                    {run.excerpt || t('runs.list.noText')}
                  </span>
                  <span className="flex items-center justify-between gap-space-sm">
                    <StatusDot tone={status.tone} label={t(status.key)} />
                    <time
                      dateTime={run.created_at}
                      className="shrink-0 text-xs text-fg-subtle"
                    >
                      {formatRelativeTime(Date.parse(run.created_at))}
                    </time>
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
        {query.isPending ? (
          <PageLoadingState scene={AppScene.SPLIT_DETAIL} compact />
        ) : query.isError && !runs.length ? (
          <PageErrorState
            scene={AppScene.SPLIT_DETAIL}
            compact
            title={t('runs.list.failed')}
            onRetry={() => void query.refetch()}
          />
        ) : !runs.length ? (
          <PageEmptyState
            scene={AppScene.SPLIT_DETAIL}
            compact
            title={t('runs.list.empty')}
            description={t('runs.list.emptyDescription')}
          />
        ) : (
          <ScrollLoadMore
            hasMore={query.hasNextPage}
            loading={query.isFetchingNextPage}
            failed={query.isFetchNextPageError}
            onLoadMore={query.fetchNextPage}
          />
        )}
      </nav>
    </div>
  )
}
