import {
  lazy,
  Suspense,
  useEffect,
  useEffectEvent,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react'
import { useMutation } from '@tanstack/react-query'
import {
  Clapperboard,
  Frame,
  Film,
  MessageSquarePlus,
  ShieldCheck,
} from 'lucide-react'
import { creative, newId } from '@/api/creative'
import { reviews, type Screening } from '@/api/creative-reviews'
import type { Scope } from '@/api/creative-team'
import { pending } from '@/api/creative-jobs'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { SelectWithSearch } from '@/components/ui/select-with-search'
import { Problem, useText } from './common'
import { Poster } from './media'
import { useRequest } from './receipts'
import { isDirty } from './desk'
import { useDesk, useJobs, useSession } from './session'
import { useSceneVersion } from './use-scene-version'
import { duration, indexCut, timecode } from './timeline'

const Proof = lazy(() =>
  import('./board').then((m) => ({ default: m.BoardProof })),
)

export type ReviewSeed = { revision_id: string; media_id: string }
type Props = {
  scope: Scope
  items: Screening[]
  seed?: ReviewSeed
  open: (row: Screening) => void
  save: () => void
}
export function NewScreening({ scope, items, seed, open, save }: Props) {
  const ctx = useSession()
  const { pid, data, assets, library, caps } = ctx
  const base = data.revision
  const tx = useText()
  const initial = useDesk((s) => s.view === 'board')
  const dirty = useDesk(isDirty)
  const field = useId()
  const [rid, pick] = useState(seed?.revision_id ?? base.id)
  const { revision, past } = useSceneVersion(rid)
  const doc = revision?.document
  const shots = useMemo(
    () => (doc ? indexCut(doc, library).video : []),
    [doc, library],
  )
  const [kind, mode] = useState<Screening['kind']>(
    seed
      ? 'review'
      : (initial || !base.document.clips.length) &&
          base.document.board.layers.length
        ? 'board'
        : 'review',
  )
  const board = kind === 'board'
  const [custom, rename] = useState<string | null>(null)
  const name = (
    data.project.title +
    ' · ' +
    (revision ? tx('vLabel', { n: revision.number }) : '') +
    ' · ' +
    tx(board ? 'board' : 'cut')
  ).slice(0, 120)
  const title = (custom ?? name).trim()
  const query = useJobs()
  const request = useRequest()
  const recent =
    query.data?.filter((j) => j.kind === 'review' && j.revision_id === rid) ??
    []
  const still = data.assets.find(
    (a) => a.origin.kind === 'board' && a.origin.revision_id === rid,
  )
  const media = board
    ? still?.id
    : seed && seed.revision_id === rid
      ? seed.media_id
      : recent.find((j) => j.state === 'complete')?.id
  const existing = items.find((s) => s.kind === kind && s.revision_id === rid)
  const [waiting, watch] = useState('')
  const attempt = useRef<{ input: string; key: string } | null>(null)

  const start = useMutation({
    retry: false,
    gcTime: 0,
    mutationFn: async (id?: string) => {
      if (!id && board) {
        const input = rid + ':' + title
        if (attempt.current?.input !== input)
          attempt.current = { input, key: newId() }
        const asset = await creative.freeze(
          pid,
          rid,
          title,
          attempt.current.key,
        )
        assets([asset])
        id = asset.id
      }
      if (!id) throw new Error('delivery_missing')
      return reviews.create(
        scope,
        { kind, title, revision_id: rid, media_id: id },
        newId(),
      )
    },
    onSuccess: open,
  })
  const done = recent.find((j) => j.id === waiting)
  const sent = useRef('')
  const check = useEffectEvent(() => {
    if (!waiting || !done || pending(done) || sent.current === done.id) return
    sent.current = done.id
    if (done.state === 'complete') start.mutate(done.id)
  })
  useEffect(() => {
    check()
  }, [waiting, done?.state])
  const submit = () => {
    if (existing) {
      open(existing)
      return
    }
    watch('')
    if (media || board) {
      start.mutate(media)
      return
    }
    const live = recent.find(pending)
    if (live) {
      watch(live.id)
      return
    }
    request.mutate(
      { kind: 'review', body: { revision_id: rid }, key: newId() },
      { onSuccess: (j) => watch(j.id) },
    )
  }
  const rendering = !!waiting && !!done && pending(done) && !query.isError
  const failed =
    waiting && !rendering && !query.isError && done?.state !== 'complete'
      ? done?.error || 'delivery_missing'
      : undefined
  const busy = rendering || request.isPending || start.isPending
  const available = board ? doc?.board.layers.length : doc?.clips.length
  const ok =
    !!existing ||
    (!!available && !!title && (!!media || caps.media) && !query.isLoading)
  const display = board ? [still] : shots.slice(0, 3).map((s) => s.asset)
  const history = data.history.filter((v) => v.branch_id === scope.bid)
  if (revision && !history.some((v) => v.id === revision.id))
    history.unshift(revision)
  const origin = data.branches.find((b) => b.id === scope.bid)
  return (
    <div className="rv-creation">
      <section className="rv-cover">
        <div className="rv-cover-title">
          <strong>{data.project.title}</strong>
          <span>
            {origin?.title}
            {revision?.label && revision.label !== data.project.title
              ? ' · ' + revision.label
              : ''}
          </span>
        </div>
        <div className="rv-sheet" data-count={display.length}>
          {display.length ? (
            display.map((asset, i) => (
              <div key={i}>
                {asset ? (
                  <Poster space={ctx} asset={asset} detail={i === 0} />
                ) : board && doc && available ? (
                  <Suspense fallback={<Frame />}>
                    <Proof board={doc.board} zoom={1} />
                  </Suspense>
                ) : board ? (
                  <Frame />
                ) : (
                  <Film />
                )}
                {!board && <code>{timecode(shots[i].start)}</code>}
              </div>
            ))
          ) : (
            <Film />
          )}
        </div>
        {doc && (
          <div className="rv-cover-info">
            <code>
              {caps.formats[board ? doc.board.format : doc.format].join(' × ')}
            </code>
            {board ? (
              <>
                <span>{tx('layerCount', { n: doc.board.layers.length })}</span>
                {!!available && (
                  <span>{tx(still ? 'rvBoardReady' : 'rvBoardProof')}</span>
                )}
              </>
            ) : (
              <>
                <span>{tx('rvShots', { n: doc.clips.length })}</span>
                <code>{timecode(duration(doc))}</code>
              </>
            )}
          </div>
        )}
      </section>
      <div className="rv-form">
        <div className="rv-field">
          <h2>{tx('rvCreate')}</h2>
          <p>{tx(board ? 'rvNoticeBoard' : 'rvNotice')}</p>
        </div>
        {dirty && (
          <div className="rv-field">
            <p>{tx('rvDraftNotice')}</p>
            <Button size="sm" variant="outline" onClick={save} disabled={busy}>
              {tx('rvCurrentEdit')}
            </Button>
          </div>
        )}
        <div className="rv-field">
          <strong>{tx('rvSavedCut')}</strong>
          <SelectWithSearch
            ariaLabel={tx('rvSavedCut')}
            value={rid}
            disabled={busy}
            onChange={(v) => {
              if (v) {
                pick(v)
                rename(null)
                watch('')
                start.reset()
                request.reset()
              }
            }}
            options={history.map((h) => ({
              value: h.id,
              label:
                tx('vLabel', { n: h.number }) +
                ' · ' +
                h.label +
                (h.id === base.id ? ' · ' + tx('rvHead') : ''),
            }))}
          />
          <SegmentedControl
            fullWidth
            aria-label={tx('rvSource')}
            value={kind}
            disabled={busy}
            onValueChange={(v) => {
              mode(v)
              rename(null)
              start.reset()
              watch('')
            }}
            options={[
              { value: 'review', icon: <Clapperboard />, label: tx('rvVideo') },
              { value: 'board', icon: <Frame />, label: tx('rvBoard') },
            ]}
          />
        </div>
        {!existing && (
          <Label htmlFor={field} className="rv-field">
            {tx('rvTitle')}
            <Input
              id={field}
              value={custom ?? name}
              maxLength={120}
              onChange={(e) => rename(e.target.value)}
              disabled={busy || !available}
            />
          </Label>
        )}
        {existing && <p>{existing.title}</p>}
        {!existing && doc && (
          <p>
            {tx(
              !available
                ? board
                  ? 'rvNoBoard'
                  : 'rvNoVideo'
                : media
                  ? 'rvReady'
                  : caps.media
                    ? 'rvFree'
                    : 'rvNoRender',
            )}
          </p>
        )}
        <Problem
          reason={
            failed ??
            start.error ??
            request.error ??
            past.error ??
            (query.isError && !board ? query.error : null)
          }
        />
        {rendering && <output>{tx('rvRendering')}</output>}
        <Button loading={busy} disabled={!ok} onClick={submit}>
          <MessageSquarePlus />
          {tx(
            existing
              ? 'rvExisting'
              : media
                ? 'rvStart'
                : board
                  ? 'rvFreeze'
                  : 'rvRender',
          )}
        </Button>
        <div className="rv-row rv-snapshot-tip">
          <ShieldCheck />
          <small>{tx(board ? 'rvExactBoard' : 'rvExact')}</small>
        </div>
      </div>
    </div>
  )
}
