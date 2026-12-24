import { useMutation, useQueryClient } from '@tanstack/react-query'
import { MutationErrorFeedback } from '@/lib/mutation-error-feedback'
import { Loader, RefreshCw } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import type { Bake } from '@/api/creative-stage'
import type { EditorPackage } from '@/api/creative-exchange'
import type { Takes } from '@/api/creative-takes'
import { jobs, pending, type Plan, type Receipt } from '@/api/creative-jobs'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { useSession, useDesk, useJobs } from './session'
import { isDirty } from './desk'
import { dateTime, Problem, Tool, useText } from './common'

type Request =
  | { kind: 'bake'; body: Bake; key: string }
  | { kind: 'plan'; body: Plan; key: string }
  | { kind: 'takes'; body: Takes; key: string }
  | { kind: 'review' | 'package'; body: EditorPackage; key: string }
  | { job: Receipt; action: 'cancel' | 'resume' }
  | { job: Receipt; action: 'choose'; previous: string | null }

export function useRequest() {
  const cache = useQueryClient()
  const { pid, jobKey } = useSession()
  return useMutation({
    mutationFn: (r: Request) =>
      'job' in r
        ? r.action === 'choose'
          ? jobs.choose(pid, r.job, r.previous)
          : jobs.change(pid, r.job, r.action)
        : r.kind === 'bake'
          ? jobs.bake(pid, r.body, r.key)
          : r.kind === 'takes'
            ? jobs.takes(pid, r.body, r.key)
            : jobs.request(pid, r.kind, r.body, r.key),
    retry: false,
    gcTime: 0,
    meta: { errorFeedback: MutationErrorFeedback.Local },
    onSuccess: async (item) => {
      await cache.cancelQueries({ queryKey: jobKey })
      cache.setQueryData<Receipt[]>(jobKey, (prev) =>
        [item, ...(prev ?? []).filter((x) => x.id !== item.id)].slice(0, 50),
      )
    },
    onSettled: () => void cache.invalidateQueries({ queryKey: jobKey }),
  })
}

export function SaveFirst({ save }: { save: () => void }) {
  const dirty = useDesk(isDirty)
  const tx = useText()
  if (!dirty) return null
  return (
    <div className="cs-notice">
      <span>{tx('saveForJob')}</span>
      <Button size="sm" variant="outline" onClick={save}>
        {tx('save')}
      </Button>
    </div>
  )
}

export function Activity({
  plans = false,
  children,
}: {
  plans?: boolean
  children: (job: Receipt) => ReactNode
}) {
  const tx = useText()
  const recent = useJobs()
  const list =
    recent.data?.filter(
      (j) => !j.motion && !j.bake && (j.kind === 'plan') === plans,
    ) ?? []
  if (recent.isLoading) return <output>{tx('loading')}</output>
  if (!list.length && !recent.isError) return null
  return (
    <div className="cs-form">
      <header className="cs-line">
        <strong>{tx('requests')}</strong>
        <Tool
          label={tx('checkActivity')}
          onClick={() => void recent.refetch()}
          disabled={recent.isFetching}
        >
          <RefreshCw />
        </Tool>
      </header>
      <Problem reason={recent.error} />
      {list.map((job) => (
        <Result key={job.id} job={job}>
          {job.state === 'complete' && children(job)}
        </Result>
      ))}
    </div>
  )
}

function Result({ job, children }: { job: Receipt; children: ReactNode }) {
  const tx = useText()
  const { data } = useSession()
  const mutation = useRequest()
  const version = data.history.find((x) => x.id === job.revision_id)
  const [stopping, confirm] = useState(false)
  const exporting = job.kind !== 'plan' && pending(job)
  const cancellable = job.state === 'queued' || exporting
  const resumable = job.kind !== 'plan' && job.state === 'interrupted'
  return (
    <section className="cs-receipt">
      <div className="cs-line">
        <strong>
          {tx(job.scenes ? 'pgPackName' : job.exchange ? 'exKit' : job.kind)}
        </strong>
        <span
          className="inline-flex items-center gap-space-xs"
          aria-live="polite"
        >
          {pending(job) && <Loader className="size-icon-xs animate-spin" />}
          {tx(job.state)}
        </span>
      </div>
      <div className="cs-muted">
        {[
          dateTime(job.created_at),
          version
            ? tx('taskSource', { n: version.number })
            : job.revision_id.slice(0, 8),
          job.bytes
            ? tx('sizeMb', { n: (job.bytes / 1024 ** 2).toFixed(2) })
            : job.model,
        ]
          .filter(Boolean)
          .join(' · ')}
      </div>
      {job.kind === 'plan' &&
        (job.tokens !== null || job.cost_usd !== null) && (
          <div className="cs-muted">
            {[
              job.tokens !== null ? tx('usage', { n: job.tokens }) : '',
              job.cost_usd === null
                ? tx('costNotSet')
                : tx('costValue', { n: job.cost_usd.toFixed(6) }),
            ]
              .filter(Boolean)
              .join(' · ')}
          </div>
        )}
      <Problem
        reason={
          mutation.error ??
          job.error ??
          (job.kind === 'plan' && job.state === 'interrupted'
            ? 'dispatch_unknown'
            : null)
        }
      />
      {children}
      {(cancellable || resumable) && (
        <Button
          size="sm"
          variant="outline"
          loading={mutation.isPending}
          onClick={() => {
            if (exporting) confirm(true)
            else
              mutation.mutate({
                job,
                action: cancellable ? 'cancel' : 'resume',
              })
          }}
        >
          {tx(
            exporting
              ? 'stopExport'
              : cancellable
                ? 'cancel'
                : job.scenes
                  ? 'pgPackResume'
                  : 'resume',
          )}
        </Button>
      )}
      {exporting && stopping && (
        <ConfirmDialog
          open
          onOpenChange={confirm}
          title={tx('stopCurrentExport', {
            name: tx(
              job.scenes ? 'pgPackName' : job.exchange ? 'exKit' : job.kind,
            ),
          })}
          description={tx('stopExportHint')}
          cancelLabel={tx('keepExport')}
          confirmLabel={tx('stopExport')}
          pending={mutation.isPending}
          onConfirm={() => {
            if (!mutation.isPending) mutation.mutate({ job, action: 'cancel' })
          }}
        >
          <p>
            {[version?.label, dateTime(job.created_at)]
              .filter(Boolean)
              .join(' · ')}
          </p>
          <Problem reason={mutation.error} />
        </ConfirmDialog>
      )}
    </section>
  )
}
