import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link2 } from 'lucide-react'
import {
  AppScene,
  PageErrorState,
  PageLoadingState,
} from '@/components/patterns'
import { StatusDot } from '@/components/patterns/status-dot'
import { StreamingXMarkdown } from '@/components/chat/streaming-x-markdown'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import {
  useRunActions,
  useRunCommand,
  useRunEvents,
  useRunRelease,
  useRunSnapshot,
} from '@/hooks/use-run-request'
import { copyToClipboardWithFeedback } from '@/lib/clipboard'
import { runClient } from '@/lib/runs/client'
import type { RunSnapshot } from '@/lib/runs/contract.generated'
import type { RunView } from '@/lib/runs/follower'
import { isTerminal } from '@/lib/runs/projection'
import { useAuthStore } from '@/stores/auth'
import { releaseLabels } from '../release-labels'
import {
  failureKey,
  interruptionKey,
  isGone,
  isSignedOut,
  statusCopy,
} from '../run-copy'
import { CommandNotice } from './command-notice'
import { RunActions } from './run-actions'
import { RunForm } from './run-form'

/** A lost connection says nothing about the run, and the text says so. */
function ConnectionNotice({ connection }: Pick<RunView, 'connection'>) {
  const { t } = useTranslation()
  const clearSession = useAuthStore((state) => state.clearSession)
  if (connection === 'signed-out')
    return (
      <Alert variant="warning" role="alert">
        <AlertDescription className="flex flex-wrap items-center justify-between gap-space-sm">
          <p>{t('runs.connection.signedOut')}</p>
          <Button size="sm" variant="outline" onClick={clearSession}>
            {t('runs.connection.signIn')}
          </Button>
        </AlertDescription>
      </Alert>
    )
  if (connection !== 'retrying' && connection !== 'polling') return null
  return (
    <output className="block text-sm text-fg-muted">
      {t(`runs.connection.${connection}`)}
    </output>
  )
}

/** The end of a run in words. An unknown outcome is never called a failure. */
function Ending({ view }: { view: RunView }) {
  const { t } = useTranslation()
  if (view.status === 'interrupted')
    return (
      <Alert variant="warning">
        <AlertTitle>{t('runs.status.interrupted')}</AlertTitle>
        <AlertDescription>{t(interruptionKey(view.code))}</AlertDescription>
      </Alert>
    )
  if (view.status === 'failed')
    return (
      <Alert variant="destructive">
        <AlertDescription>{t(failureKey(view.code))}</AlertDescription>
      </Alert>
    )
  const key = view.redacted
    ? 'runs.ended.redacted'
    : view.status === 'cancelled'
      ? 'runs.ended.cancelled'
      : view.status === 'completed' && !view.answer
        ? 'runs.ended.noAnswer'
        : null
  return key ? <p className="text-sm text-fg-muted">{t(key)}</p> : null
}

interface RunDetailProps {
  agentId: string
  runId: string
  /** The beginning of what was asked, as the list shows it. */
  excerpt?: string | null
}

export function RunDetail(props: RunDetailProps) {
  const { t } = useTranslation()
  const snapshot = useRunSnapshot(props.runId)
  const { data, error } = snapshot
  if (data && data.target.id === props.agentId)
    return <LiveRun {...props} snapshot={data} />
  if (snapshot.isPending) return <PageLoadingState scene={AppScene.WORKSPACE} />
  if (isSignedOut(error))
    return (
      <div className="mx-auto w-full max-w-3xl p-space-lg">
        <ConnectionNotice connection="signed-out" />
      </div>
    )
  const failed = snapshot.isError && !isGone(error)
  return failed ? (
    <PageErrorState
      scene={AppScene.WORKSPACE}
      title={t('runs.connection.failed')}
      onRetry={() => void snapshot.refetch()}
    />
  ) : (
    <Gone />
  )
}

function Gone() {
  const { t } = useTranslation()
  return (
    <PageErrorState
      scene={AppScene.WORKSPACE}
      title={t('runs.connection.gone')}
      description={t('runs.connection.goneDescription')}
    />
  )
}

function LiveRun({
  agentId,
  runId,
  excerpt,
  snapshot,
}: RunDetailProps & { snapshot: RunSnapshot }) {
  const { t } = useTranslation()
  const [asking, setAsking] = useState(false)
  const { view, refresh } = useRunEvents(agentId, runId)
  const status = view.status ?? snapshot.status
  const waiting = view.waiting
  const forms = waiting && Object.keys(waiting.forms).length > 0
  const watching =
    !isTerminal(status) &&
    view.connection !== 'signed-out' &&
    view.connection !== 'gone'
  const actions = useRunActions(runId, watching)
  const sent = actions.data?.actions.filter((action) => action.sent).length ?? 0
  const release = useRunRelease(
    agentId,
    forms ? snapshot.target.revision : null,
  )
  const cancel = useRunCommand(agentId, refresh, refresh)
  const answer = useRunCommand(agentId, refresh, refresh)
  const [answered, setAnswered] = useState('')
  if (view.connection === 'gone') return <Gone />

  const copy = statusCopy(status, waiting)
  const visit = waiting && `${waiting.interaction_id}:${waiting.revision}`
  const canCancel = watching && status !== 'cancel_requested'
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-space-md px-space-lg py-space-lg">
      <div className="flex flex-wrap items-center justify-between gap-space-sm">
        <output>
          <StatusDot tone={copy.tone} label={t(copy.key)} className="text-sm" />
        </output>
        <div className="flex items-center gap-space-xs">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t('runs.copyLink')}
            title={t('runs.copyLink')}
            onClick={() =>
              void copyToClipboardWithFeedback(
                window.location.href,
                t('runs.linkCopied'),
                t('runs.copyFailed'),
              )
            }
          >
            <Link2 className="size-icon-sm" />
          </Button>
          {canCancel ? (
            <Button
              variant="outline"
              size="sm"
              disabled={cancel.pending || cancel.unconfirmed}
              onClick={() => setAsking(true)}
            >
              {t('runs.cancel.action')}
            </Button>
          ) : null}
        </div>
      </div>
      <ConnectionNotice connection={view.connection} />
      {excerpt ? (
        <p className="self-end rounded-radius-lg bg-sunken px-space-base py-space-sm text-sm break-words text-fg">
          {excerpt}
        </p>
      ) : null}
      {watching ? <CommandNotice {...cancel} /> : null}
      {forms ? (
        <RunForm
          key={visit}
          waiting={waiting}
          labels={releaseLabels(release.data)}
          pending={answer.pending}
          locked={answer.unconfirmed || !watching}
          onSubmit={(response) => {
            setAnswered(visit ?? '')
            answer.send(runClient.submitInteraction(runId, waiting, response))
          }}
        />
      ) : waiting ? (
        <p className="text-sm text-fg-muted">{t('runs.form.approval')}</p>
      ) : null}
      {/* Still said when the form has gone, because somebody else sent it. */}
      {!visit || visit === answered ? <CommandNotice {...answer} /> : null}
      {view.answer ? (
        <StreamingXMarkdown content={view.answer} isStreaming={false} />
      ) : null}
      {isTerminal(status) && view.status ? <Ending view={view} /> : null}
      <RunActions query={actions} />
      <p className="text-xs break-all text-fg-subtle">
        {t('runs.id')} {runId}
      </p>
      <ConfirmDialog
        open={asking && canCancel}
        onOpenChange={setAsking}
        variant="destructive"
        title={t('runs.cancel.title')}
        description={
          sent
            ? `${t('runs.cancel.description')} ${t('runs.cancel.sent', { count: sent })}`
            : t('runs.cancel.description')
        }
        confirmLabel={t('runs.cancel.action')}
        cancelLabel={t('runs.cancel.keep')}
        onConfirm={() => {
          setAsking(false)
          cancel.send(runClient.cancelRun(runId))
        }}
      />
    </div>
  )
}
