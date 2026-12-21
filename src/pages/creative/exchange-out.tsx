import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Download,
  FileArchive,
  Film,
  LockKeyhole,
  PackageCheck,
  RefreshCcw,
} from 'lucide-react'
import { newId } from '@/api/creative'
import type { Camera as Rig } from '@/api/creative-script'
import { jobs, pending, type Receipt } from '@/api/creative-jobs'
import { Button } from '@/components/ui/button'
import { SelectWithSearch } from '@/components/ui/select-with-search'
import { Slider } from '@/components/ui/slider'
import { Problem, Tool, useText } from './common'
import { useDesk, useJobs, useSession, useTimeline } from './session'
import { useRequest } from './receipts'
import { aimAt, resizeKeys } from './take-window'
import { Picture } from './monitor'
import { Poster } from './media'
import { timecode, type Segment } from './timeline'
import { download } from './download'

type Bindings = Record<string, string>
function Frame({ item, rig }: { item: Segment; rig?: Rig }) {
  const tx = useText()
  const { caps } = useSession()
  const format = useDesk((s) => s.base.document.format)
  const [w, h] = caps.formats[format]
  const frames = item.clip.frames
  const [at, move] = useState(frames - 1)
  const aim =
    rig && aimAt(resizeKeys(rig.keys, { start: 0, end: frames, frame: at }), at)
  const span = aim ? 10000 / aim.zoom : 100
  return (
    <>
      <div className="ex-matte">
        <div
          className="ex-picture"
          style={{
            aspectRatio: w + '/' + h,
            width: 'min(100%, ' + (w / h) * 100 + 'cqh)',
          }}
        >
          <Picture item={item} frame={item.start + at} playing={false} />
          {aim && (
            <div
              aria-hidden
              className="ex-crop"
              style={{
                left: ((100 - span) * aim.x) / 1000 + '%',
                top: ((100 - span) * aim.y) / 1000 + '%',
                width: span + '%',
                height: span + '%',
              }}
            />
          )}
        </div>
        {aim && (
          <span className="ex-aim">
            <Camera />
            {tx('exRef')} · {Math.round(aim.zoom)}%
          </span>
        )}
      </div>
      <div className="ex-scrub">
        <code>{timecode(item.start + at)}</code>
        <Slider
          aria-label={tx('exFrame')}
          aria-valuetext={timecode(item.start + at)}
          min={0}
          max={Math.max(1, frames - 1)}
          step={1}
          disabled={frames === 1}
          value={[at]}
          onValueChange={([f]) => move(f)}
        />
        <small>{tx('frames', { n: frames })}</small>
      </div>
    </>
  )
}

function ShotPicker({
  items,
  at,
  select,
  bindings,
}: {
  items: Segment[]
  at: number
  select: (n: number) => void
  bindings: Bindings
}) {
  const tx = useText()
  const space = useSession()
  const first = Math.max(0, Math.min(at - 2, items.length - 5))
  const label = (s: Segment) =>
    tx('exWhere', { n: s.index + 1, title: s.shot.title })
  return (
    <>
      <div className="ex-picker">
        <Tool label={tx('prev')} disabled={!at} onClick={() => select(at - 1)}>
          <ChevronLeft />
        </Tool>
        <SelectWithSearch
          ariaLabel={tx('exShot')}
          options={items.map((s) => ({ label: label(s), value: s.clip.id }))}
          value={items[at].clip.id}
          onChange={(id) => {
            const i = items.findIndex((s) => s.clip.id === id)
            if (i >= 0) select(i)
          }}
        />
        <Tool
          label={tx('next')}
          disabled={at === items.length - 1}
          onClick={() => select(at + 1)}
        >
          <ChevronRight />
        </Tool>
      </div>
      <div className="ex-film">
        {items.slice(first, first + 5).map((s) => (
          <button
            type="button"
            key={s.clip.id}
            aria-label={
              label(s) + (bindings[s.clip.id] ? ' · ' + tx('exBound') : '')
            }
            aria-pressed={s.index === at}
            title={s.shot.title}
            onClick={() => select(s.index)}
          >
            {s.asset ? (
              <Poster space={space} asset={s.asset} />
            ) : (
              <Clapperboard />
            )}
            <span>
              {String(s.index + 1).padStart(2, '0')}
              {bindings[s.clip.id] && <Camera />}
              {s.clip.locked && <LockKeyhole />}
            </span>
          </button>
        ))}
      </div>
    </>
  )
}

function KitDownload({ job }: { job: Receipt }) {
  const tx = useText(),
    { pid } = useSession()
  const file = useMutation({
    mutationFn: async () =>
      download(
        await jobs.content(pid, job),
        'Cairvo-Edit-' + job.id.slice(0, 8) + '.zip',
      ),
    retry: false,
    gcTime: 0,
  })
  return (
    <>
      <Button loading={file.isPending} onClick={() => file.mutate()}>
        <Download />
        {tx('exDownload')}
      </Button>
      <small>
        {tx('sizeMb', { n: ((job.bytes ?? 0) / 1024 ** 2).toFixed(2) })}
        {job.sha256 && (
          <>
            {' '}
            ·{' '}
            <code title={job.sha256}>
              {tx('rvDigest', { value: job.sha256.slice(0, 12) })}
            </code>
          </>
        )}
      </small>
      <Problem reason={file.error} />
    </>
  )
}

export function ExchangeOut({ blocked }: { blocked: boolean }) {
  const tx = useText(),
    { video, positions, length } = useTimeline()
  const base = useDesk((s) => s.base),
    focus = useDesk((s) => s.focus)
  const [at, select] = useState(positions.get(focus)?.index ?? 0)
  const [bindings, bind] = useState<Bindings>({})
  const active = useJobs()
  const submit = useRequest()
  const item = video[at] ?? video[0]
  const cameras = base.document.book?.cameras ?? []
  const uid = item?.clip.id
  const rig = cameras.find((c) => c.id === bindings[uid])
  const count = Object.keys(bindings).length
  const job = active.data?.find((j) => j.id === submit.data?.id) ?? submit.data
  const working = submit.isPending || !!(job && pending(job))
  const finished = job?.state === 'complete'
  const busy = active.data?.some((j) => j.kind === 'package' && pending(j))
  if (!item) return <p>{tx('noCut')}</p>
  return (
    <div className="ex-grid">
      <div className="ex-rail">
        <ShotPicker
          items={video}
          at={item.index}
          select={select}
          bindings={bindings}
        />
        <Frame key={uid} item={item} rig={rig} />
        {cameras.length > 0 ? (
          <>
            <div className="ex-camera">
              <strong>
                <Camera />
                {tx('exCamera')}
              </strong>
              <SelectWithSearch
                ariaLabel={tx('exCamera')}
                disabled={working}
                options={[
                  { label: tx('exNone'), value: 'none' },
                  ...cameras.map((c) => ({ label: c.title, value: c.id })),
                ]}
                value={rig?.id ?? 'none'}
                onChange={(id) => {
                  const next = { ...bindings }
                  if (!id || id === 'none') delete next[uid]
                  else next[uid] = id
                  bind(next)
                  submit.reset()
                }}
              />
            </div>
            {rig && <small>{tx('exPath')}</small>}
          </>
        ) : (
          <small>{tx('exNoRig')}</small>
        )}
      </div>
      <div className="ex-summary">
        <strong>
          <FileArchive />
          {tx('exParts')}
        </strong>
        <div className="ex-facts">
          <div>
            <Film />
            {tx('exRange', { shots: video.length, time: timecode(length) })}
          </div>
          <div>
            <Camera />
            {tx('exRig', { n: count })}
          </div>
        </div>
        <p>{tx('exPrivacy')}</p>
        <small>{tx('exUSD')}</small>
        <div className="ex-actions">
          {finished ? <KitDownload key={job.id} job={job} /> : null}
          <Button
            variant={finished ? 'outline' : 'default'}
            disabled={
              blocked || working || busy || active.isLoading || active.isError
            }
            loading={working}
            onClick={() =>
              submit.mutate({
                kind: 'package',
                key: newId(),
                body: { revision_id: base.id, exchange: { cameras: bindings } },
              })
            }
          >
            {finished ? <RefreshCcw /> : <PackageCheck />}
            {tx(finished ? 'exAgain' : 'exMake')}
          </Button>
          {(working || busy) && (
            <output>{tx(working ? 'exWorking' : 'exPending')}</output>
          )}
          <Problem reason={submit.error ?? job?.error ?? active.error} />
        </div>
      </div>
    </div>
  )
}
