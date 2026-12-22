import { useId, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import {
  FileCheck2,
  Download,
  LoaderCircle,
  Plus,
  RefreshCw,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { MutationErrorFeedback } from '@/lib/mutation-error-feedback'
import {
  renders,
  working,
  type RenderCatalog,
  type RenderJob,
} from '@/api/creative-renders'
import { APIError } from '@/api/client'
import { useObjectUrl } from './media'
import { download } from './download'
import { isDirty } from './desk'
import { useSession, useDesk } from './session'
import { Problem, useText, type Label as TextKey } from './common'
import { Details, toolLabel } from './render-details'
import { useStripFocus } from './render-source'
import { useExpired } from './render-plan'

const mutation = {
  retry: false,
  gcTime: 0,
  networkMode: 'always',
  meta: { errorFeedback: MutationErrorFeedback.Local },
} as const
export function status(job: RenderJob): TextKey {
  switch (job.status) {
    case 'completed':
      return job.asset_id ? 'xrKept' : 'xrVerified'
    case 'cancel_requested':
      return 'xrCancelling'
    case 'cancelled':
      return 'xrCancelled'
    case 'interrupted':
      return 'xrStopped'
    case 'failed':
      return job.failure === 'timeout'
        ? 'xrTimeout'
        : job.failure === 'invalid_output'
          ? 'xrInvalid'
          : 'xrFailed'
    default:
      return job.events.at(-1)?.type === 'artifact.checking'
        ? job.case.profile === 'remotion'
          ? 'xrDecoding'
          : 'xrChecking'
        : 'xrRunning'
  }
}
export function Result({
  job,
  book,
  refresh,
  change,
  inspect,
  next,
}: {
  job: RenderJob
  book: RenderCatalog
  refresh: () => void
  change: (j: RenderJob) => void
  inspect: (id: string) => void
  next: () => void
}) {
  const tx = useText()
  const space = useSession()
  const id = useId()
  const base = useDesk((s) => s.base)
  const stale = useDesk(
    (s) => isDirty(s) || s.committing || s.base.id !== job.case.revision_id,
  )
  const expired = useExpired(job.expires)
  const history = useStripFocus(job.id)
  const path = { pid: space.pid, bid: base.branch_id }
  const tool = book.choices.find(
    (t) => t.pin.version_id === job.case.pin.version_id,
  )!
  const label = toolLabel(tool, tx)
  const clip = job.case.profile === 'remotion'
  const busy = working(job)
  const source = base.document.board.layers.find(
    (l) => l.id === job.case.layer_id,
  )?.asset_id
  const part =
    job.case.revision_id === base.id && source && space.library.get(source)
  const [title, setTitle] = useState(() =>
    [part && part.name, label].filter(Boolean).join(' · ').slice(0, 120),
  )
  const file = useQuery({
    queryKey: [
      'creative',
      space.owner,
      'render-media',
      path,
      job.id,
      job.artifact?.sha256,
    ],
    queryFn: ({ signal }) => renders.content(path, job, signal),
    enabled: !!job.artifact && !expired,
    retry: false,
    gcTime: 0,
    staleTime: Infinity,
  })
  const url = useObjectUrl(expired || file.isError ? undefined : file.data)
  const cancel = useMutation({
    ...mutation,
    mutationFn: () => renders.cancel(path, job.id),
    onSuccess: change,
    onSettled: refresh,
  })
  const save = useMutation({
    ...mutation,
    mutationFn: () => {
      const state = space.store.getState()
      if (
        isDirty(state) ||
        state.committing ||
        state.base.id !== job.case.revision_id
      )
        throw new APIError(412, 'STALE', 'revision_changed')
      return renders.keep(path, job, title)
    },
    onSuccess: (asset) => {
      space.assets([asset])
      change({ ...job, asset_id: asset.id })
    },
    onSettled: refresh,
  })
  const exportFile = useMutation({
    ...mutation,
    mutationFn: () => renders.content(path, job),
    onSuccess: (blob) =>
      download(blob, 'Cairvo-' + job.id.slice(0, 8) + (clip ? '.mp4' : '.png')),
    onError: refresh,
  })
  const kept = !!(job.asset_id || save.data)
  const saved = job.asset_id && space.library.get(job.asset_id)
  const until = new Date(job.expires * 1000).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  })
  const failed = job.status === 'failed' || job.status === 'interrupted'
  return (
    <div className="csr-columns">
      <section className="csr-stage">
        <header className="csr-toolbar">
          <strong>
            {part && <bdi>{part.name} · </bdi>}
            {label}
          </strong>
          <small>
            {clip
              ? tx('xrMovie')
              : tx('xrImage', {
                  width: job.output.width,
                  height: job.output.height,
                })}
          </small>
        </header>
        <div className="csr-monitor" aria-busy={busy || file.isLoading}>
          {expired ? (
            <p>{tx('xrMissing')}</p>
          ) : url ? (
            clip ? (
              <video
                src={url}
                aria-label={label}
                controls
                muted
                playsInline
                loop
                preload="auto"
              />
            ) : (
              <img src={url} alt={label} />
            )
          ) : file.error ? (
            <div>
              <Problem reason={file.error} />
              <Button variant="outline" onClick={() => void file.refetch()}>
                {tx('retry')}
              </Button>
            </div>
          ) : (
            <output className="csr-state">
              {(busy || file.isLoading) && (
                <LoaderCircle className="animate-spin" aria-hidden />
              )}
              <span>{tx(file.isLoading ? 'xrCopy' : status(job))}</span>
            </output>
          )}
        </div>
        <div className="csr-metrics">
          <span>{tx(job.case.palette === 'brass' ? 'xrBrass' : 'xrJade')}</span>
          {!expired && (job.artifact || busy) && (
            <small>{tx('xrUntil', { time: until })}</small>
          )}
        </div>
        <div className="csr-history">
          {book.jobs.map((j) => (
            <button
              type="button"
              key={j.id}
              ref={j.id === job.id ? history : undefined}
              aria-pressed={j.id === job.id}
              onClick={() => inspect(j.id)}
            >
              <span>
                {j.case.profile === 'remotion' ? 'MP4' : 'PNG'} ·{' '}
                {new Date(j.events[0].at).toLocaleTimeString()}
              </span>
              <small>{tx(status(j))}</small>
            </button>
          ))}
        </div>
      </section>
      <div className="csr-aside">
        <div className="csr-controls">
          <output className="csr-verdict" data-success={!!job.artifact}>
            {job.artifact && <FileCheck2 aria-hidden />}
            {tx(status(job))}
          </output>
          <p>
            {busy
              ? tx('xrNoWait')
              : failed || !job.artifact
                ? tx('xrWindow')
                : tx(clip ? 'xrFlat' : 'xrStill', { n: job.output.frames })}
          </p>
          {job.artifact && !kept && !stale && !expired && (
            <Label htmlFor={id} className="csr-title-field">
              {tx('xrName')}
              <Input
                id={id}
                value={title}
                disabled={save.isPending}
                maxLength={120}
                onChange={(e) => {
                  save.reset()
                  setTitle(e.target.value)
                }}
              />
            </Label>
          )}
          {saved && <bdi>{saved.name}</bdi>}
          {stale && !kept && job.artifact && <p>{tx('xrStale')}</p>}
          <Details tool={tool} job={job} environment={book.environment} />
        </div>
        <div className="csr-actions">
          <Problem reason={save.error ?? cancel.error ?? exportFile.error} />
          {busy ? (
            <Button
              variant="outline"
              disabled={cancel.isPending || job.status === 'cancel_requested'}
              onClick={() => cancel.mutate()}
            >
              {tx('xrCancel')}
            </Button>
          ) : (
            <>
              {job.artifact && !expired && (
                <>
                  {!kept && !stale && (
                    <Button
                      disabled={!title.trim() || !url || save.isPending}
                      onClick={() => save.mutate()}
                    >
                      <Plus />
                      {tx(save.isPending ? 'xrSaving' : 'xrKeep')}
                    </Button>
                  )}
                  <Button
                    variant="outline"
                    disabled={!url || exportFile.isPending}
                    onClick={() => exportFile.mutate()}
                  >
                    <Download />
                    {tx('xrDownload')}
                  </Button>
                </>
              )}
              <Button variant="ghost" onClick={next}>
                <RefreshCw />
                {tx('xrFresh')}
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
