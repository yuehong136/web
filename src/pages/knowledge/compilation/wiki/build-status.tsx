import { useState } from 'react'
import {
  CircleAlert,
  FileClock,
  LoaderCircle,
  MoreHorizontal,
  RefreshCw,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { TaskProgress } from '@/components/patterns/task-group'
import {
  ActionMenu,
  ActionMenuContent,
  ActionMenuItem,
  ActionMenuLabel,
  ActionMenuSeparator,
  ActionMenuTrigger,
} from '@/components/ui/action-menu'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { compilationKeys } from '@/hooks/use-knowledge-compilation'
import { formatDate, formatRelativeTime } from '@/lib/utils'
import { Feedback } from '../common'
import { BuildLogSheet, BuildProgress, progressPercent } from './build-progress'
import type { Build } from './use-build'
import type { ReadingAddress } from './use-reading-address'

/** The one line above the text, only while there is something to do or to wait for. */
export function BuildNotice({
  build,
  address,
}: {
  build: Build
  address: ReadingAddress
}) {
  const { t } = useTranslation()
  const { state, submit, trace, changed, empty } = build
  const [confirm, ask] = useState(false)
  // A generated wiki may hold manual changes, so replacing it is confirmed.
  const run = () => (empty ? submit.mutate('run') : ask(true))
  if (trace.isError)
    return (
      <div className="wiki-notice">
        <Feedback error={trace.error} retry={() => void trace.refetch()} />
      </div>
    )
  const failure = !confirm && submit.error && submit.variables !== 'clear' && (
    <div className="wiki-notice">
      <Feedback error={submit.error} />
    </div>
  )
  if (state === 'running') {
    const progress = build.progress ?? 0
    const percent = progressPercent(progress)
    const title = t(
      empty
        ? 'knowledge.compilation.buildRunning'
        : 'knowledge.compilation.buildUpdating',
    )
    const details = {
      title,
      progress,
      message: trace.data?.progress_msg ?? '',
      action: progress < 1 && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          loading={submit.isPending}
          onClick={() => submit.mutate('stop')}
        >
          {t('knowledge.compilation.stop')}
        </Button>
      ),
    }
    if (empty)
      return (
        <>
          <BuildProgress key={trace.data?.id} {...details} />
          {failure}
        </>
      )
    return (
      <>
        <div className="wiki-notice">
          <LoaderCircle
            aria-hidden
            className="size-icon-sm shrink-0 animate-spin text-accent-fg motion-reduce:animate-none"
          />
          <output className="min-w-0">{title}</output>
          <span className="wiki-notice-progress">
            <TaskProgress
              value={percent}
              max={100}
              label={t('knowledge.compilation.running')}
              description={`${percent}%`}
            />
            <span className="text-xs text-fg-muted tabular-nums">
              {percent}%
            </span>
          </span>
          <BuildLogSheet key={trace.data?.id} {...details} update />
          {details.action}
        </div>
        {failure}
      </>
    )
  }
  if (build.changes?.isError && state !== 'failed')
    return (
      <div className="wiki-notice" role="alert">
        <CircleAlert
          aria-hidden
          className="size-icon-sm shrink-0 text-warning-fg"
        />
        <p className="min-w-0 flex-1">
          {t('knowledge.compilation.wikiSourcesFailed')}
        </p>
        <Button
          type="button"
          size="sm"
          variant="outline"
          loading={build.changes.isFetching}
          onClick={() => void build.changes?.refetch()}
        >
          {t('knowledge.common.retry')}
        </Button>
      </div>
    )
  if ((state === 'none' || state === 'done') && !build.noSources)
    return failure || null
  const failed = state === 'failed'
  const Icon = failed ? CircleAlert : FileClock
  return (
    <>
      <div className="wiki-notice" role={failed ? 'alert' : 'status'}>
        <Icon
          aria-hidden
          className={
            failed
              ? 'size-icon-sm shrink-0 text-danger-fg'
              : 'size-icon-sm shrink-0 text-warning-fg'
          }
        />
        <p className="min-w-0 flex-1">
          {build.noSources
            ? t('knowledge.compilation.buildNoSources')
            : state === 'stale'
              ? build.delta
                ? t('knowledge.compilation.wikiChanges', {
                    added: build.delta.newly_uploaded,
                    removed: build.delta.removed,
                  })
                : t('knowledge.compilation.buildStale', { count: changed })
              : failed
                ? t(
                    empty
                      ? 'knowledge.compilation.buildFailed'
                      : 'knowledge.compilation.buildFailedKept',
                  )
                : state === 'stopped'
                  ? t('knowledge.compilation.buildStopped')
                  : t('knowledge.compilation.buildGone')}
        </p>
        {build.noSources ? (
          <Button asChild size="sm" variant="outline">
            <Link to={address.to({ view: 'setup' })}>
              {t('knowledge.compilation.openRules')}
            </Link>
          </Button>
        ) : (
          <Button
            type="button"
            size="sm"
            variant="outline"
            loading={submit.isPending}
            onClick={run}
          >
            {t(
              failed
                ? 'knowledge.common.retry'
                : 'knowledge.compilation.regenerate',
            )}
          </Button>
        )}
      </div>
      {failure}
      <RegenerateDialog build={build} open={confirm} onOpenChange={ask} />
    </>
  )
}

function RegenerateDialog({
  build: { submit, kind },
  open,
  onOpenChange,
}: {
  build: Build
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { t } = useTranslation()
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t(
        kind === 'artifact'
          ? 'knowledge.compilation.regenerateTitle'
          : 'knowledge.compilation.regenerateSkillsTitle',
      )}
      description={t(
        kind === 'artifact'
          ? 'knowledge.compilation.regenerateNote'
          : 'knowledge.compilation.regenerateSkillsNote',
      )}
      confirmLabel={t('knowledge.compilation.regenerate')}
      pending={submit.isPending}
      onConfirm={() =>
        submit.mutate('run', { onSuccess: () => onOpenChange(false) })
      }
    >
      <Feedback error={submit.variables === 'run' ? submit.error : null} />
    </ConfirmDialog>
  )
}

/** When the results were made, and everything that changes them as a whole. */
export function BuildMenu({
  id,
  build,
  canClear,
}: {
  id: string
  build: Build
  canClear: boolean
}) {
  const { t } = useTranslation()
  const client = useQueryClient()
  const [asking, ask] = useState<'run' | 'clear' | null>(null)
  const { kind, submit, trace, state, empty, builtAt } = build
  const busy =
    trace.isPending || trace.isError || submit.isPending || state === 'running'
  const clearLabel = t(
    kind === 'artifact'
      ? 'knowledge.compilation.clear'
      : 'knowledge.compilation.deleteSkillTree',
  )
  const built =
    !!builtAt &&
    !empty &&
    t('knowledge.compilation.builtAt', { time: formatRelativeTime(builtAt) })
  return (
    <>
      {built && (
        <span
          title={formatDate(builtAt)}
          className="shrink-0 text-xs text-fg-subtle max-md:hidden"
        >
          {built}
        </span>
      )}
      <ActionMenu>
        <ActionMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={t('knowledge.compilation.resultActions')}
          >
            <MoreHorizontal aria-hidden className="size-icon-sm" />
          </Button>
        </ActionMenuTrigger>
        <ActionMenuContent align="end">
          {/* On phones the views need the whole row. */}
          {built && (
            <ActionMenuLabel className="md:hidden">{built}</ActionMenuLabel>
          )}
          <ActionMenuItem
            disabled={busy || build.noSources || build.changes?.isError}
            onSelect={() => (empty ? submit.mutate('run') : ask('run'))}
          >
            <Sparkles aria-hidden className="size-icon-sm" />
            {t(
              empty
                ? 'knowledge.compilation.run'
                : 'knowledge.compilation.regenerate',
            )}
          </ActionMenuItem>
          <ActionMenuItem
            onSelect={() =>
              void client.invalidateQueries({
                queryKey: compilationKeys.dataset(id),
              })
            }
          >
            <RefreshCw aria-hidden className="size-icon-sm" />
            {t('knowledge.common.refresh')}
          </ActionMenuItem>
          {canClear && (
            <>
              <ActionMenuSeparator />
              <ActionMenuItem
                danger
                disabled={busy}
                onSelect={() => ask('clear')}
              >
                <Trash2 aria-hidden className="size-icon-sm" />
                {clearLabel}
              </ActionMenuItem>
            </>
          )}
        </ActionMenuContent>
      </ActionMenu>
      <RegenerateDialog
        build={build}
        open={asking === 'run'}
        onOpenChange={(open) => ask(open ? 'run' : null)}
      />
      <ConfirmDialog
        open={asking === 'clear'}
        onOpenChange={(open) => ask(open ? 'clear' : null)}
        title={clearLabel}
        description={t(
          kind === 'artifact'
            ? 'knowledge.compilation.clearNote'
            : 'knowledge.compilation.deleteSkillTreeNote',
        )}
        variant="destructive"
        pending={submit.isPending}
        onConfirm={() => submit.mutate('clear', { onSuccess: () => ask(null) })}
      >
        {t(`knowledge.compilation.${kind}`)}
        <Feedback error={submit.variables === 'clear' ? submit.error : null} />
      </ConfirmDialog>
    </>
  )
}
