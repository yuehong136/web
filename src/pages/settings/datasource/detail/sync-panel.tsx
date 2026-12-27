import { useId, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  CircleAlert,
  CircleCheck,
  CircleDashed,
  CirclePause,
  Link2,
  LoaderCircle,
  type LucideIcon,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { ROUTES } from '@/constants'
import type { SyncChange } from '@/hooks/use-datasource-request'
import { cn, formatDate, formatRelativeTime } from '@/lib/utils'
import { DataSourceStatus, type IDataSourceLog } from '../types'
import { SyncActions } from './sync-actions'
import type { ConfigSection } from './sync-error'
import { SyncFailure } from './sync-failure'
import {
  describeSync,
  finishedAt,
  startedAt,
  type SyncPhase,
} from './sync-status'
import { describeResult, formatUntil } from './sync-text'
import { useNow } from './use-now'

const LOOKS: Record<SyncPhase, { icon: LucideIcon; tone: string }> = {
  notStarted: { icon: CircleDashed, tone: 'bg-fill-muted text-fg-muted' },
  unlinked: { icon: Link2, tone: 'bg-warning-soft text-warning-fg' },
  running: { icon: LoaderCircle, tone: 'bg-info-soft text-info-fg' },
  pruning: { icon: LoaderCircle, tone: 'bg-info-soft text-info-fg' },
  queued: { icon: LoaderCircle, tone: 'bg-info-soft text-info-fg' },
  waiting: { icon: CircleCheck, tone: 'bg-success-soft text-success-fg' },
  paused: { icon: CirclePause, tone: 'bg-warning-soft text-warning-fg' },
  failed: { icon: CircleAlert, tone: 'bg-danger-soft text-danger-fg' },
}

const Time = ({ value }: { value: number }) => (
  <time dateTime={new Date(value).toISOString()} title={formatDate(value)}>
    {formatRelativeTime(value)}
  </time>
)

/**
 * The one place that says how the source is doing: whether it works, when it
 * last ran, what that brought in and what went wrong, with the actions beside
 * it.
 */
export function SyncPanel({
  status,
  history,
  historyLoading = false,
  dirty,
  pending,
  onChange,
  onFix,
}: {
  status: DataSourceStatus
  history?: { logs: IDataSourceLog[]; total: number }
  historyLoading?: boolean
  /** The form below has changes that are not saved. */
  dirty: boolean
  pending?: SyncChange
  onChange: (change: SyncChange, options?: { onSettled: () => void }) => void
  onFix: (section: ConfigSection) => void
}) {
  const { t } = useTranslation()
  const heldReasonId = useId()
  const now = useNow()
  const state = describeSync(status, history, now)
  const { phase, linked, current, lastRun, lastSuccess, nextRunAt } = state
  const { icon: Icon, tone } = LOOKS[phase]
  const spins = Icon === LoaderCircle
  const unlinked = linked === false
  const live = spins && phase !== 'queued'

  const facts: { key: string; node: ReactNode }[] = []
  if (live && current) {
    const started = startedAt(current)
    if (started)
      facts.push({
        key: 'started',
        node: (
          <>
            {t('datasource.sync.startedAt')} <Time value={started} />
          </>
        ),
      })
    if (current.new_docs_indexed)
      facts.push({
        key: 'progress',
        node: t('datasource.sync.documentsSoFar', {
          count: current.new_docs_indexed,
        }),
      })
  } else if (lastRun) {
    const ended = finishedAt(lastRun)
    if (ended)
      facts.push({
        key: 'last',
        node: (
          <>
            {t(
              lastRun.status === DataSourceStatus.FAILED
                ? 'datasource.sync.lastFailed'
                : 'datasource.sync.lastSync',
            )}{' '}
            <Time value={ended} />
          </>
        ),
      })
    if (lastRun.status === DataSourceStatus.COMPLETED)
      facts.push({
        key: 'result',
        node: (
          <span className={cn(lastRun.error_count && 'text-warning-fg')}>
            {describeResult(t, lastRun)}
          </span>
        ),
      })
    else if (lastSuccess && finishedAt(lastSuccess))
      facts.push({
        key: 'success',
        node: (
          <>
            {t('datasource.sync.lastSuccess')}{' '}
            <Time value={finishedAt(lastSuccess)!} />
          </>
        ),
      })
  }
  if (phase === 'waiting' && nextRunAt)
    facts.push({
      key: 'next',
      node: t('datasource.sync.next', { time: formatUntil(nextRunAt, now) }),
    })

  const hint = unlinked
    ? t('datasource.sync.unlinkedHint')
    : phase === 'notStarted'
      ? t('datasource.sync.notStartedHint')
      : undefined

  return (
    <section
      aria-label={t('datasource.sync.label')}
      data-slot="sync-panel"
      data-phase={phase}
      className="flex flex-col gap-space-base rounded-radius-xl border border-line-subtle bg-surface p-space-md"
    >
      <div className="ds-panel-head gap-space-base">
        <span
          aria-hidden="true"
          className={cn(
            'flex size-10 shrink-0 items-center justify-center rounded-radius-lg transition-colors duration-(--motion-menu)',
            tone,
          )}
        >
          <Icon
            className={cn(
              'size-icon-md',
              spins && 'animate-spin motion-reduce:animate-none',
            )}
          />
        </span>
        <div className="min-w-0">
          <h2 aria-live="polite" className="text-base font-semibold text-fg">
            {t(
              phase === 'waiting' && history && !lastRun
                ? 'datasource.sync.phase.first'
                : `datasource.sync.phase.${phase}`,
            )}
          </h2>
          {hint ? (
            <p className="mt-space-2xs text-sm text-fg-muted">{hint}</p>
          ) : null}
          {historyLoading ? (
            <Skeleton className="mt-space-xs h-4 w-56 max-w-full" />
          ) : facts.length ? (
            <p className="mt-space-2xs text-sm text-fg-muted tabular-nums">
              {facts.map(({ key, node }, index) => (
                <span key={key}>
                  {index ? <span aria-hidden="true"> · </span> : null}
                  {node}
                </span>
              ))}
            </p>
          ) : null}
          {state.knowledgeBases.length ? (
            <KnowledgeBases items={state.knowledgeBases} />
          ) : null}
        </div>
        <div className="ds-panel-actions flex flex-wrap items-center gap-space-sm">
          {unlinked ? (
            <Button
              asChild
              variant={
                dirty || status === DataSourceStatus.PENDING
                  ? 'outline'
                  : 'default'
              }
            >
              <Link to={ROUTES.KNOWLEDGE}>
                {t('datasource.sync.openKnowledge')}
              </Link>
            </Button>
          ) : null}
          <SyncActions
            status={status}
            linked={linked}
            held={dirty}
            heldReasonId={heldReasonId}
            pending={pending}
            onChange={onChange}
          />
        </div>
      </div>
      {dirty && status !== DataSourceStatus.PENDING ? (
        <p id={heldReasonId} className="text-xs text-fg-subtle">
          {t('datasource.sync.heldReason')}
        </p>
      ) : null}
      {state.failure ? (
        <SyncFailure key={state.failure.id} log={state.failure} onFix={onFix} />
      ) : null}
    </section>
  )
}

/** As far as the newest runs show; a long list ends in a count. */
function KnowledgeBases({ items }: { items: { id: string; name: string }[] }) {
  const { t } = useTranslation()
  const shown = items.slice(0, 3)
  return (
    <p className="mt-space-2xs flex flex-wrap items-baseline gap-x-space-sm text-sm text-fg-muted">
      <span>{t('datasource.sync.into')}</span>
      {shown.map(({ id, name }) => (
        <Link
          key={id}
          to={`${ROUTES.KNOWLEDGE}/${encodeURIComponent(id)}`}
          className="max-w-full truncate rounded-radius-sm text-fg underline-offset-4 focus-ring hover:underline"
        >
          {name}
        </Link>
      ))}
      {items.length > shown.length ? (
        <span>
          {t('datasource.sync.moreKnowledgeBases', {
            count: items.length - shown.length,
          })}
        </span>
      ) : null}
    </p>
  )
}
