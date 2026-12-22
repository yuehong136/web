import { useRef, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import {
  ArrowRight,
  Boxes,
  CheckCircle2,
  ChevronRight,
  Download,
  FileArchive,
  Film,
  Loader,
  PackageOpen,
  RotateCcw,
  ShieldCheck,
  X,
} from 'lucide-react'
import type { Scenes } from '@/api/creative-exchange'
import { jobs, pending, type Receipt } from '@/api/creative-jobs'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Input } from '@/components/ui/input'
import {
  ModalRoot,
  ModalContent,
  ModalTitle,
  ModalDescription,
  ModalTrigger,
  ModalClose,
} from '@/components/ui/modal-primitives'
import { Switch } from '@/components/ui/switch'
import { MutationErrorFeedback } from '@/lib/mutation-error-feedback'
import { Problem, useText, dateTime } from '@/pages/creative/common'
import { isDirty } from '@/pages/creative/desk'
import { download } from '@/pages/creative/download'
import { useObjectUrl } from '@/pages/creative/media'
import { useRequest } from '@/pages/creative/receipts'
import { useDesk, useJobs, useSession } from '@/pages/creative/session'
import { SceneBinding } from '@/pages/creative/stage/scene-binding'
import { useTitleProof } from '@/pages/creative/stage/use-title-proof'
import { DeliveryPreview } from '@/pages/creative/stage/delivery-preview'
import {
  checkedDelivery,
  packProgress,
  sceneKeys,
  verifyShot,
} from '@/pages/creative/stage/scene-package'
import type { Stage } from '@/pages/creative/stage/use-stage'
import { useSubmission } from '@/pages/creative/stage/use-submission'
import { timecode } from '@/pages/creative/timeline'
import './scene-delivery.css'

function Included({ titled }: { titled: boolean }) {
  const tx = useText()
  return (
    <section className="pg-include">
      <h3>{tx('pgPackFiles')}</h3>
      <div>
        <Film />
        {tx('pgPackMovies')}
        <span>{titled ? 'MP4 · MOV' : 'MP4'}</span>
      </div>
      <div>
        <Boxes />
        {tx('pgPackScenes')}
        <span>BLEND · GLB</span>
      </div>
      <div>
        <PackageOpen />
        {tx('pgPackClockFile')}
        <span>USD · OTIO</span>
      </div>
    </section>
  )
}

function TitleForm({
  on,
  toggle,
  fields,
  change,
  compose,
}: {
  on: boolean
  toggle: (b: boolean) => void
  fields: NonNullable<Scenes['title']>
  compose: (on: boolean) => void
  change: (value: NonNullable<Scenes['title']>) => void
}) {
  const tx = useText()
  return (
    <div className="pg-title-form">
      <div className="pg-delivery-row">
        <h3>{tx('pgPackCredit')}</h3>
        <Switch
          size="sm"
          checked={on}
          onCheckedChange={toggle}
          aria-label={tx('pgPackCredit')}
        />
      </div>
      {on && (
        <>
          <Input
            onCompositionStart={() => compose(true)}
            onCompositionEnd={() => compose(false)}
            autoComplete="off"
            label={tx('pgPackActor')}
            maxLength={16}
            value={fields.name}
            onChange={(e) => change({ ...fields, name: e.currentTarget.value })}
          />
          <Input
            onCompositionStart={() => compose(true)}
            onCompositionEnd={() => compose(false)}
            autoComplete="off"
            label={tx('pgPackCreditText')}
            maxLength={40}
            value={fields.caption}
            onChange={(e) =>
              change({ ...fields, caption: e.currentTarget.value })
            }
          />
        </>
      )}
      <p>
        {tx(
          on && (!fields.name.trim() || !fields.caption.trim())
            ? 'pgPackInput'
            : 'pgPackCreditHelp',
        )}
      </p>
    </div>
  )
}

function Run({
  job,
  inspect,
}: {
  job: Receipt
  inspect: (index: number) => void
}) {
  const tx = useText(),
    mutate = useRequest()
  const [confirm, ask] = useState(false)
  const v = job.scenes!
  const inProgress = pending(job)
  return (
    <>
      <div className="pg-delivery-row" aria-live="polite">
        <strong>{tx(inProgress ? packProgress[v.stage] : job.state)}</strong>
        <span>
          {v.done} / {v.total}
        </span>
      </div>
      {inProgress && (
        <>
          <progress
            value={v.done}
            max={v.total + 1}
            aria-label={tx(packProgress[v.stage])}
          />
          <p>{tx('pgPackRun')}</p>
          <Button size="sm" variant="outline" onClick={() => ask(true)}>
            {tx('pgPackStop')}
          </Button>
          <ConfirmDialog
            open={confirm}
            onOpenChange={ask}
            title={tx('pgPackCancel')}
            description={tx('pgStopHelp')}
            cancelLabel={tx('pgPackStay')}
            confirmLabel={tx('pgPackStop')}
            pending={mutate.isPending}
            onConfirm={() => mutate.mutate({ job, action: 'cancel' })}
          >
            <Problem reason={mutate.error} />
          </ConfirmDialog>
        </>
      )}
      <Problem reason={job.error ?? mutate.error} />
      {job.error === 'scene_binding_failed' && v.done < v.total && (
        <Button variant="outline" size="sm" onClick={() => inspect(v.done)}>
          {tx('pgBindingFix', { n: v.done + 1 })}
          <ChevronRight />
        </Button>
      )}
      {job.state === 'interrupted' && (
        <Button
          size="sm"
          loading={mutate.isPending}
          onClick={() => mutate.mutate({ job, action: 'resume' })}
        >
          {tx('pgPackResume')}
        </Button>
      )}
    </>
  )
}

function Stamp({ job }: { job: Receipt }) {
  const tx = useText()
  const v = job.scenes!
  return (
    <>
      <div className="pg-stamp">
        <CheckCircle2 className="size-icon-md" />
        <strong>{tx('pgPackInfo')}</strong>
      </div>
      <p>
        {dateTime(job.created_at)} · {v.width} × {v.height} ·{' '}
        {tx('pgFrames', { n: v.frames })}
      </p>
      <details>
        <summary>{tx('pgPackReport')}</summary>
        <span>MP4 · SHA-256</span>
        <code>{v.movie_sha256}</code>
        <span>ZIP · SHA-256</span>
        <code>{job.sha256}</code>
      </details>
    </>
  )
}

export function SceneDelivery({ s }: { s: Stage }) {
  const { owner, pid, data, store } = useSession(),
    tx = useText()
  const { revision } = data
  const player = useRef<HTMLVideoElement>(null)
  const dirty = useDesk(isDirty)
  const { video, length } = s.timeline
  const [open, toggle] = useState(false)
  const [at, select] = useState(s.subject.index)
  const [credit, title] = useState(false)
  const [composing, compose] = useState(false)
  const [fields, update] = useState({ name: '', caption: '' })
  const [draft, edit] = useState(false)
  const [editingFrom, remount] = useState<string>()
  const history = useJobs()
  const submit = useSubmission(s, () => edit(false))
  const recent = history.data?.filter(
    (j) => j.scenes && j.revision_id === revision.id,
  )
  const running = recent?.find(pending)
  const existing = running ?? recent?.[0]
  const job = draft || dirty || s.active ? undefined : existing
  const ready = job?.state === 'complete'
  const occupied = history.data?.some((j) => j.kind === 'package' && pending(j))
  const eligible = video.length > 0 && video.length <= 8 && length <= 1152
  const shown = eligible ? video : []
  const audit = useQuery({
    queryKey: sceneKeys.preflight(owner, pid, revision.id, open ? shown : []),
    queryFn: () => Promise.all(shown.map(verifyShot)),
    enabled: open && eligible,
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
  })
  const movie = useQuery({
    queryKey: sceneKeys.film(owner, pid, job),
    queryFn: ({ signal }) => jobs.movie(pid, job!, signal),
    enabled: open && ready,
    retry: false,
    gcTime: 0,
    staleTime: Infinity,
  })
  const detail = useQuery({
    queryKey: sceneKeys.detail(owner, pid, job),
    queryFn: async ({ signal }) =>
      checkedDelivery(job!, await jobs.get(pid, job!.id, signal), shown),
    enabled:
      open &&
      !!job &&
      !pending(job) &&
      (ready || (!!job.scenes?.titled && editingFrom !== job.id)),
    retry: false,
    gcTime: 0,
    staleTime: Infinity,
  })
  const file = useObjectUrl(movie.data)
  const archive = useMutation({
    mutationFn: (item: Receipt) => jobs.content(pid, item),
    onSuccess: (blob, item) =>
      download(blob, 'Cairvo-Studio-' + item.id.slice(0, 8) + '.zip'),
    retry: false,
    gcTime: 0,
    meta: { errorFeedback: MutationErrorFeedback.Local },
  })
  const ids = audit.data?.flatMap((k) => (k.id ? [k.id] : [])) ?? []
  const missing = audit.data?.findIndex((k) => !!k.issue) ?? -1
  const selected = shown[at] ?? shown[0]
  const pin = credit
    ? { name: fields.name.trim(), caption: fields.caption.trim() }
    : null
  const proof = useTitleProof(
    owner,
    pid,
    revision.id,
    open && !job && !composing && eligible ? pin : null,
  )
  const binding = detail.data?.checks?.[at]
  const input = {
    kind: 'package' as const,
    body: { revision_id: revision.id, scenes: { jobs: ids, title: pin } },
  }
  const retry = submit.same(input)
  const canSend =
    eligible &&
    ids.length === video.length &&
    (!pin || (!!proof.url && !proof.error)) &&
    !occupied &&
    !history.isPending &&
    !history.isError &&
    !s.active &&
    !dirty
  const name = tx('pgPack')
  function visit(index: number, page: 'pgWork' | 'pgRig' = 'pgWork') {
    toggle(false)
    s.pick(video[index])
    s.choose(null)
    s.visit(page)
  }
  const status = missing >= 0 ? (audit.data?.[at]?.issue ? at : missing) : -1
  return (
    <ModalRoot
      open={open}
      onOpenChange={(v) => {
        if (v) {
          s.pause()
          if (running) edit(false)
        }
        if (!v) compose(false)
        toggle(v)
      }}
    >
      <ModalTrigger
        render={
          <Button
            className="pg-deliver"
            variant="outline"
            size="sm"
            aria-label={name}
          />
        }
      >
        {running ? <Loader className="animate-spin" /> : <PackageOpen />}
        <span>{name}</span>
      </ModalTrigger>
      <ModalContent className="pg-delivery">
        <header>
          <div>
            <ModalTitle className="text-lg font-semibold">
              {tx('pgPackTitle')}
            </ModalTitle>
            <ModalDescription>
              {tx('vLabel', { n: revision.number })} ·{' '}
              {tx('pgPackClock', { n: video.length, time: timecode(length) })}
            </ModalDescription>
          </div>
          <ModalClose
            render={
              <Button variant="ghost" size="icon-sm" aria-label={tx('close')} />
            }
          >
            <X />
          </ModalClose>
        </header>
        <div className="pg-delivery-main">
          {eligible && selected ? (
            <DeliveryPreview
              key={ready ? job.id : 'preflight'}
              shots={shown}
              selected={at}
              select={select}
              verified={audit.data}
              file={file}
              title={!job && at === video.length - 1 ? pin : null}
              proof={proof.url}
              film={ready}
              player={player}
            />
          ) : (
            <Problem reason="scene_range" />
          )}
          <aside>
            {job ? (
              <>
                {ready ? (
                  <Stamp job={job} />
                ) : (
                  <Run job={job} inspect={(index) => visit(index, 'pgRig')} />
                )}
                {ready && binding && <SceneBinding v={binding} index={at} />}
                <Included titled={!!job.scenes?.titled} />
              </>
            ) : (
              <>
                <div className="pg-delivery-row">
                  <h3>{tx('pgPackClips')}</h3>
                  <output className={missing >= 0 ? 'text-warning-fg' : ''}>
                    {audit.data
                      ? tx('pgPackCount', { done: ids.length, n: video.length })
                      : tx('pgPackCheck')}
                  </output>
                </div>
                {s.active ? (
                  <p>{tx('pgPackReview')}</p>
                ) : dirty ? (
                  <p>{tx('saveForJob')}</p>
                ) : status >= 0 ? (
                  <>
                    <p>{tx('pgPackHint')}</p>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => visit(status)}
                    >
                      <span className="pg-ellip">
                        {shown[status]?.shot.title}
                      </span>
                      {tx('pgPackFix')}
                      <ChevronRight />
                    </Button>
                  </>
                ) : (
                  <p>{tx('pgPackScoped')}</p>
                )}
                {eligible && (
                  <TitleForm
                    on={credit}
                    toggle={(v) => {
                      compose(false)
                      title(v)
                      if (v) select(video.length - 1)
                    }}
                    compose={compose}
                    fields={fields}
                    change={(v) => {
                      update(v)
                      select(video.length - 1)
                    }}
                  />
                )}
                {proof.busy && <output>{tx('pgProofPending')}</output>}
                <Problem reason={proof.error} />
                <Included titled={credit} />
                {occupied && <p>{tx('pgPackBusy')}</p>}
              </>
            )}
            {submit.recovering && <output>{tx('pgReconciling')}</output>}
            <Problem
              reason={
                history.error ??
                audit.error ??
                submit.error ??
                detail.error ??
                movie.error ??
                archive.error
              }
            />
            {(audit.isError ||
              history.isError ||
              movie.isError ||
              proof.canRetry ||
              detail.isError) && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  if (history.isError) void history.refetch()
                  if (audit.isError) void audit.refetch()
                  if (detail.isError) void detail.refetch()
                  if (proof.canRetry) void proof.retry()
                  if (movie.isError) void movie.refetch()
                }}
              >
                {tx('retry')}
              </Button>
            )}
          </aside>
        </div>
        <footer>
          {job && !pending(job) ? (
            <Button
              variant="ghost"
              size="sm"
              loading={detail.isFetching && !!job.scenes?.titled}
              disabled={
                !!job.scenes?.titled &&
                editingFrom !== job.id &&
                !detail.data?.title
              }
              onClick={() => {
                if (editingFrom !== job.id) {
                  remount(job.id)
                  title(!!job.scenes?.titled)
                  if (detail.data?.title) {
                    update(detail.data.title)
                    select(video.length - 1)
                  }
                }
                edit(true)
                archive.reset()
              }}
            >
              <RotateCcw />
              {tx('pgPackEdit')}
            </Button>
          ) : draft && existing?.state === 'complete' && !dirty ? (
            <Button variant="ghost" size="sm" onClick={() => edit(false)}>
              {tx('pgPackPrevious')}
            </Button>
          ) : (
            <span className="pg-cost">
              <ShieldCheck />
              {tx('pgPackCost')}
            </span>
          )}
          <div>
            {ready && job ? (
              <>
                <Button
                  variant="outline"
                  disabled={!movie.data}
                  onClick={() => {
                    if (movie.data)
                      download(
                        movie.data,
                        'Cairvo-' + job.id.slice(0, 8) + '.mp4',
                      )
                  }}
                >
                  <Download />
                  {tx('pgDownload')}
                </Button>
                <Button
                  loading={archive.isPending}
                  onClick={() => archive.mutate(job)}
                >
                  <FileArchive />
                  {tx('pgZip')} ·{' '}
                  {tx('sizeMb', {
                    n: ((job.bytes ?? 0) / 1024 ** 2).toFixed(1),
                  })}
                </Button>
              </>
            ) : job ? (
              <Button variant="outline" onClick={() => toggle(false)}>
                {tx('close')}
              </Button>
            ) : s.active ? (
              <Button onClick={() => toggle(false)}>{tx('close')}</Button>
            ) : dirty ? (
              <Button
                onClick={() => {
                  toggle(false)
                  s.save()
                }}
              >
                {tx('save')}
              </Button>
            ) : (
              <Button
                disabled={!canSend}
                loading={submit.pending}
                onClick={() => {
                  if (canSend && !isDirty(store.getState())) submit.send(input)
                }}
              >
                {tx(retry ? 'pgRetrySame' : 'pgPackExport')}
                <ArrowRight />
              </Button>
            )}
          </div>
        </footer>
      </ModalContent>
    </ModalRoot>
  )
}
