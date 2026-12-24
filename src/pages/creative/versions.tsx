import {
  lazy,
  Suspense,
  useEffect,
  useEffectEvent,
  useId,
  useState,
} from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useBlocker, useNavigate } from 'react-router-dom'
import { Check, Eye, GitBranch, GitMerge, History, Save, X } from 'lucide-react'
import { creative, newId } from '@/api/creative'
import type { Cut, Preview, Revision } from '@/api/creative-document'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogHeader,
  DialogBody,
  DialogFooter,
} from '@/components/ui/dialog'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { ROUTES } from '@/constants'
import { dateTime, message, Problem, Tool, useText } from './common'
import { useTransferAddress, removedTransfer } from './use-transfer-address'
import { deferRefresh } from '@/pages/creative/refresh-guard'
import { stageChanged } from './stage/address'
import { removedMission, useMissionAddress } from './use-mission-address'
import { isDirty } from './desk'
import { ReviewStops } from './frame-review'
import { useDesk, useSession } from './session'
import { describePlacement } from './placement-description'
import { timecode } from './timeline'

function usePreflight(document: Cut) {
  const { pid, owner, sharedBranch } = useSession()
  const base = useDesk((s) => s.base)
  const [key] = useState(newId)
  const label = useText()('vLabel', { n: base.number + 1 })
  const preview = useQuery({
    queryKey: ['creative', owner, pid, 'preflight', base.id, key, label],
    queryFn: ({ signal }) =>
      creative.preview(
        pid,
        base.branch_id,
        base.id,
        { document, label },
        signal,
        !!sharedBranch,
      ),
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
  })
  return { base, label, key, preview }
}

function Impact({
  value,
  compact,
  from,
  to,
}: {
  value: Preview
  compact?: boolean
  from?: Cut
  to?: Cut
}) {
  const tx = useText()
  const { library } = useSession()
  const { duration, previous_duration, placements, board, shots } = value.impact
  const count = placements.length
  const seq = value.impact.sequence
  const takes = value.impact.takes ?? []
  const sameAudio =
    !seq && !placements.some((p) => p.track === 'a1' || p.track === 'a2')
  const summary = [
    count ? tx('savedClips', { n: count }) : '',
    seq?.book ? tx('sceneBookChanged') : '',
    seq?.dirty.length ? tx('sceneChanged', { n: seq.dirty.length }) : '',
    seq?.reusable.length ? tx('sceneReused', { n: seq.reusable.length }) : '',
    seq?.removed.length ? tx('sceneRetired', { n: seq.removed.length }) : '',
    seq?.risks.length ? tx('sceneRiskCount', { n: seq.risks.length }) : '',
    board ? tx('canvasChanged') : shots && !count ? tx('shotsChanged') : '',
    count === 1 && placements[0].uses > 1
      ? tx('uses', { n: placements[0].uses })
      : '',
    duration !== previous_duration
      ? timecode(previous_duration) + ' → ' + timecode(duration)
      : sameAudio && duration
        ? tx('preserved')
        : '',
  ]
    .filter(Boolean)
    .join(' · ')
  if (compact) return <span>{summary || tx('checkPass')}</span>
  return (
    <div className="cs-impact">
      <p>{summary}</p>
      <ul>
        {[...placements]
          .sort((a, b) => (a.start ?? -1) - (b.start ?? -1))
          .slice(0, 32)
          .map((p) => (
            <li key={p.id}>
              <span>
                {tx(p.track)} · {tx(p.change)}
              </span>
              <span>{describePlacement(p, library, tx, from, to)}</span>
              {p.start !== null && <code>{timecode(p.start)}</code>}
            </li>
          ))}
        {takes.map((t) => {
          const clip = to?.clips.find((c) => c.id === t.clip_id)
          const shot = to?.shots.find((v) => v.id === clip?.shot_id)
          return (
            <li key={t.job_id}>
              <span>{shot?.title}</span>
              <span>{tx('pgTakeFrom', { name: t.key + ' · ' + t.label })}</span>
            </li>
          )
        })}
      </ul>
      {count > 32 && <small>+{count - 32}</small>}
    </div>
  )
}

export function TrialBar({ document }: { document: Cut }) {
  const { store } = useSession()
  const { preview } = usePreflight(document)
  const board = useDesk((s) => s.view === 'board')
  const revision = useDesk((s) => s.trial?.kind === 'revision')
  const impact = preview.data?.impact
  const multiple =
    revision &&
    impact?.board &&
    impact.duration > 0 &&
    (impact.shots || impact.placements.some((p) => p.track !== 'board'))
  const unsaved = useDesk((s) => s.doc !== s.base.document)
  const tx = useText()
  return (
    <div className="cs-trial">
      <div className="cs-summary" aria-live="polite">
        <strong>{tx('inReview')}</strong>
        {preview.data ? (
          <>
            {unsaved && <span>{tx('sinceSave')}</span>}
            <Impact compact value={preview.data} />
          </>
        ) : preview.isError ? (
          <Problem reason={preview.error} />
        ) : (
          tx('checkEdit')
        )}
      </div>
      <div className="cs-tools">
        {multiple && (
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              store.setState({ playing: false, view: board ? 'cut' : 'board' })
            }
          >
            {tx(board ? 'reviewSequence' : 'reviewBoard')}
          </Button>
        )}
        {!board && preview.data && <ReviewStops value={preview.data} />}
        <Button variant="ghost" size="sm" onClick={store.getState().discard}>
          <X />
          {tx('discard')}
        </Button>
        <Button
          size="sm"
          disabled={!preview.isSuccess || preview.isFetching}
          onClick={store.getState().adopt}
        >
          <Check />
          {tx('adopt')}
        </Button>
      </div>
    </div>
  )
}

export function LeaveGuard() {
  useMissionAddress()
  useTransferAddress()
  const { store, start } = useSession()
  const draft = useDesk((s) => s.reviewDraft)
  const dirty = useDesk(isDirty)
  const tx = useText()
  const blocker = useBlocker(
    ({ currentLocation, nextLocation, historyAction }) =>
      nextLocation.pathname !== ROUTES.LOGIN &&
      !(
        historyAction === 'REPLACE' &&
        (stageChanged(currentLocation, nextLocation) ||
          removedMission(currentLocation, nextLocation) ||
          removedTransfer(currentLocation, nextLocation, start?.transfer))
      ) &&
      (isDirty(store.getState()) || store.getState().reviewDraft),
  )
  useEffect(() => {
    if (!dirty && !draft) return
    const release = import.meta.env.DEV
      ? deferRefresh(import.meta.hot)
      : undefined
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = true
    }
    window.addEventListener('beforeunload', warn)
    return () => {
      window.removeEventListener('beforeunload', warn)
      release?.()
    }
  }, [dirty, draft])
  return (
    <ConfirmDialog
      open={blocker.state === 'blocked'}
      onOpenChange={(v) => {
        if (!v) blocker.reset?.()
      }}
      onConfirm={() => blocker.proceed?.()}
      title={tx(draft ? 'bfChanged' : 'confirmLeave')}
      description={tx(draft ? 'bfChangedTip' : 'leaveNote')}
      confirmLabel={tx('leave')}
      cancelLabel={tx('stay')}
      variant="destructive"
    />
  )
}

function useFork() {
  const { pid, store } = useSession()
  const navigate = useNavigate()
  return useMutation({
    mutationFn: async ({
      id,
      title,
      doc,
      label,
      key,
    }: {
      id: string
      title: string
      doc?: Cut
      label?: string
      key: string
    }) => {
      const branch = await creative.fork(pid, id, title, key)
      if (doc && label) {
        const copy = await creative.open(pid, branch.id)
        const edit = { document: doc, label }
        const rid = copy.history.find((r) => r.number === 1)?.id
        if (!rid || copy.revision.id !== rid)
          throw new Error('revision_changed')
        const check = await creative.preview(pid, branch.id, rid, edit)
        await creative.commit(pid, branch.id, rid, edit, check.proof, key)
      }
      return branch.id
    },
    retry: false,
    onSuccess(branch) {
      store.getState().reset(store.getState().base)
      void navigate(ROUTES.CREATIVE + '/' + pid + '?branch=' + branch)
    },
  })
}

export function SaveVersion({ close }: { close: () => void }) {
  const tx = useText()
  const { pid, data, update, store, sharedBranch, team, jobKey } = useSession()
  const cache = useQueryClient()
  const doc = useDesk((s) => s.doc)
  const { preview, key, base, label: initial } = usePreflight(doc)
  const uid = useId()
  const [label, name] = useState(initial)
  const [branch, rename] = useState(
    tx('forkDefault', { n: data.branches.length + 1 }),
  )
  const fork = useFork()
  const save = useMutation({
    mutationFn: async () => {
      const edit = { document: doc, label: label.trim() }
      const plan =
        preview.data && edit.label === initial
          ? preview.data
          : await creative.preview(
              pid,
              base.branch_id,
              base.id,
              edit,
              undefined,
              !!sharedBranch,
            )
      return creative.commit(
        pid,
        base.branch_id,
        base.id,
        edit,
        plan.proof,
        key,
        team.proof(),
        !!sharedBranch,
      )
    },
    retry: false,
    onMutate: () => store.setState({ committing: true, playing: false }),
    onSettled: () => {
      store.setState({ committing: false })
      if (team.active) void team.refresh()
    },
    onSuccess(revision) {
      update((current) => ({
        ...current,
        revision,
        branches: current.branches.map((b) =>
          b.id === revision.branch_id
            ? { ...b, head: revision.number, updated_at: revision.created_at }
            : b,
        ),
        history: [
          {
            id: revision.id,
            branch_id: revision.branch_id,
            number: revision.number,
            created_at: revision.created_at,
            parent_id: revision.parent_id,
            label: revision.label,
          },
          ...(sharedBranch ? [] : current.history),
        ].slice(0, 100),
      }))
      store.getState().ack(revision)
      close()
    },
  })
  const refusal = message(save.error ?? preview.error)
  const stale = refusal === 'revision_changed'
  // Another page switched to the other take. Show its choice behind this dialog.
  const refreshTasks = useEffectEvent(() => {
    void cache.invalidateQueries({ queryKey: jobKey })
  })
  useEffect(() => {
    if (refusal === 'take_not_chosen') refreshTasks()
  }, [refusal])
  const conflict = stale && !sharedBranch
  const missingLock = !!sharedBranch && !team.held
  const foreign = team.active && !!team.status.data?.checkout && !team.held
  const pending = save.isPending || fork.isPending
  const blocked =
    (!!sharedBranch && stale) ||
    missingLock ||
    (!conflict && foreign) ||
    !label.trim() ||
    pending ||
    (conflict ? !branch.trim() : !preview.isSuccess)
  const accept = () => {
    if (!blocked) {
      if (conflict)
        fork.mutate({
          id: base.id,
          key,
          title: branch.trim(),
          label: label.trim(),
          doc,
        })
      else save.mutate()
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !pending) close()
      }}
    >
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>{tx('save')}</DialogTitle>
        </DialogHeader>
        <DialogBody className="cs-form">
          <Label htmlFor={uid + '-label'}>
            {tx('versionName')}
            <Input
              id={uid + '-label'}
              value={label}
              maxLength={120}
              onChange={(e) => name(e.target.value)}
              onKeyDown={(e) => {
                if (
                  e.key === 'Enter' &&
                  !e.nativeEvent.isComposing &&
                  !conflict
                )
                  accept()
              }}
            />
          </Label>
          <p className="cs-muted">{tx('saveExplanation')}</p>
          {preview.isPending && <output>{tx('checkEdit')}</output>}
          {preview.data && (
            <Impact value={preview.data} from={base.document} to={doc} />
          )}
          {missingLock && <p className="cs-muted">{tx('tmGrabToSave')}</p>}
          {foreign && !sharedBranch && <Problem reason="sequence_held" />}
          {sharedBranch && stale ? (
            <Problem reason="shared_outdated" />
          ) : (
            <Problem reason={save.error ?? preview.error} />
          )}
          {conflict && (
            <Label htmlFor={uid + '-branch'}>
              {tx('branchName')}
              <Input
                id={uid + '-branch'}
                value={branch}
                maxLength={80}
                onChange={(e) => rename(e.target.value)}
              />
            </Label>
          )}
          <Problem reason={fork.error} />
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" disabled={pending} onClick={close}>
            {tx('cancel')}
          </Button>
          <Button disabled={blocked} loading={pending} onClick={accept}>
            {conflict ? <GitBranch /> : <Save />}
            {tx(conflict ? 'forkSave' : 'save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

const BranchMerge = lazy(() =>
  import('./branch-merge').then((m) => ({ default: m.BranchMerge })),
)
export function Versions() {
  const { store, data, pid, caps, sharedBranch } = useSession()
  const [merge, combine] = useState(false)
  const tx = useText()
  const go = useNavigate()
  const [from, select] = useState(data.revision.id)
  const [title, name] = useState(
    tx('forkDefault', { n: data.branches.length + 1 }),
  )
  const [key] = useState(newId)
  const dirty = useDesk(isDirty)
  const fork = useFork()
  const compare = useMutation({
    mutationFn: (id: string) => creative.revision(pid, id),
    onSuccess: (old: Revision) => {
      const s = store.getState()
      s.audition('revision', () => ({
        document: old.document,
        frame: 0,
        focus: old.document.clips[0]?.id,
      }))
    },
  })
  return (
    <div className="cs-form">
      <h3>{tx('branch')}</h3>
      <div className="cs-branches">
        {data.branches.map((b) => (
          <Button
            size="sm"
            key={b.id}
            variant={b.id === data.revision.branch_id ? 'secondary' : 'ghost'}
            onClick={() => {
              if (b.id !== data.revision.branch_id)
                void go(ROUTES.CREATIVE + '/' + pid + '?branch=' + b.id)
            }}
          >
            <GitBranch />
            <span className="truncate">{b.title}</span>
            {b.id === data.revision.branch_id && <Check />}
          </Button>
        ))}
      </div>
      {caps.collaboration && !sharedBranch && data.branches.length > 1 && (
        <>
          <Button
            size="sm"
            variant="outline"
            disabled={dirty}
            onClick={() => {
              store.setState({ playing: false, failure: null })
              combine(true)
            }}
          >
            <GitMerge />
            {tx('tmMerge')}
          </Button>
          {merge && (
            <Suspense fallback={<output>{tx('loading')}</output>}>
              <BranchMerge close={() => combine(false)} />
            </Suspense>
          )}
        </>
      )}
      <h3>{tx('allVersions')}</h3>
      <div className="cs-revisions">
        {data.history.map((r) => (
          <div className="cs-line" key={r.id}>
            <button
              type="button"
              aria-pressed={r.id === from}
              onClick={() => select(r.id)}
            >
              <strong>
                {r.number} · {r.label}
              </strong>
              <small>
                {dateTime(r.created_at)}{' '}
                {r.id === data.revision.id && tx('now')}
              </small>
            </button>
            {r.id !== data.revision.id && (
              <Tool
                label={tx('tryVersion') + ' ' + r.number}
                disabled={compare.isPending}
                onClick={() => compare.mutate(r.id)}
              >
                <Eye />
              </Tool>
            )}
          </div>
        ))}
      </div>
      <Problem reason={compare.error} />
      <div className="cs-line">
        <History />
        {tx('forkHere')} · {data.history.find((r) => r.id === from)?.number}
      </div>
      <Input
        type="text"
        aria-label={tx('branchName')}
        value={title}
        maxLength={80}
        onChange={(e) => name(e.target.value)}
      />
      {dirty && <span className="cs-muted">{tx('commitFirst')}</span>}
      <Button
        variant="outline"
        disabled={!title.trim() || dirty}
        loading={fork.isPending}
        onClick={() => fork.mutate({ id: from, title: title.trim(), key })}
      >
        <GitBranch />
        {tx('newBranch')}
      </Button>
      <Problem reason={fork.error} />
    </div>
  )
}
