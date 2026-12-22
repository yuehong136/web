import { useId, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { CircleDashed, Columns2, Eye, ShieldCheck } from 'lucide-react'
import { compareTakes, type Comparison } from '@/api/creative-comparison'
import { positions, type Checked, type Finding } from '@/api/creative-evidence'
import type { MissionDetail } from '@/api/creative-missions'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { useText, Problem } from './common'
import { useRowName } from './director-strip'
import { FrameReview } from './frame-review'
import { SampleImage } from './review-sheet'
import type { ReviewSample } from './review-samples'
import { useSession } from './session'
import type { Director } from './use-director'
import './repair-comparison.css'

function Signal({ report }: { report: Checked }) {
  const tx = useText()
  return (
    <span className="rc-signal" data-warn={report.flags.length > 0}>
      {tx('vqFrames', { n: report.frames })} ·{' '}
      {report.flags.length
        ? tx('vqFlagged', { n: report.flags.length })
        : tx('vqNoFlag')}
    </span>
  )
}

function Viewer({
  view,
  old,
  next,
}: {
  view: Comparison
  old: Finding
  next?: Checked
}) {
  const tx = useText()
  const previous = view.before.find((p) => p.target_id === old.target_id)!
  const [source, ...samples] = old.samples
  const cited = samples.findIndex((s) => s.image === old.evidence[0])
  const [ordinal, seek] = useState(() =>
    next ? Math.max(0, cited) : Math.floor((samples.length - 1) / 2),
  )
  const point = samples[ordinal]
  const src = (sample: typeof point): ReviewSample => ({
    ...sample,
    kind: sample === source ? 'vqOriginal' : 'vqAfter',
    target: old.target_id,
    source: {
      type: 'citation',
      missionId: view.report_id,
      sha256: sample.sha256,
    },
  })
  const { width: w, height: h } = view.assets.find(
    (a) => a.id === old.asset_id,
  )!.properties
  const ratio = w > 0 && h > 0 ? w / h : 16 / 9
  const aligned = !next || previous.frames === next.frames
  const revised =
    next && !aligned ? (positions(next.frames).at(ordinal) ?? 0) : point.frame
  const after: ReviewSample = next
    ? {
        frame: revised,
        image: point.image,
        kind: 'vqAfter',
        target: next.target_id,
        source: { type: 'candidate', report: next },
      }
    : src(point)
  const left = tx(next ? 'rcBefore' : 'vqOriginal')
  const right = tx(next ? 'rcAfter' : 'rcBefore')
  const caption = (label: string, frame: number) =>
    tx('rcAt', { label, n: frame + 1 })
  const entry = (item: ReviewSample, label: string) => (
    <SampleImage
      key={item.source.type + item.image}
      item={item}
      caption={caption(label, item.frame)}
    />
  )
  return (
    <div className="rc-viewer">
      <div className="rc-nav">
        <SegmentedControl
          size="sm"
          aria-label={tx('vqEvidence')}
          value={String(ordinal)}
          onValueChange={(v) => seek(Number(v))}
          options={samples.map((s, i) => {
            const label = tx(
              samples.length === 1
                ? 'vqAfter'
                : i === 0
                  ? 'rcFirst'
                  : i === samples.length - 1
                    ? 'rcLast'
                    : 'rcMiddle',
            )
            return {
              value: String(i),
              label:
                s.image === old.evidence[0]
                  ? tx('rcCitedLabel', { label })
                  : label,
            }
          })}
        />
        <output aria-live="polite">
          {tx('vqFrame', { n: point.frame + 1 })} / {previous.frames}
        </output>
      </div>
      <FrameReview
        previousRatio={ratio}
        ratio={ratio}
        startPaired
        canWipe={next ? aligned : point.frame === source.frame}
        beforeLabel={left}
        afterLabel={right}
        before={entry(src(next ? point : source), left)}
        after={entry(after, right)}
      />
      {!aligned && (
        <p>
          {tx('rcUnpaired')} {caption(right, revised)}
        </p>
      )}
      <div className="rc-notes">
        {next && (
          <figure>
            <div>{entry(src(source), tx('vqOriginal'))}</div>
            <figcaption>{tx('vqOriginal')}</figcaption>
          </figure>
        )}
        <div>
          <b>
            {tx('rcOldNote')}
            {cited >= 0 &&
              ' · ' + tx('vqFrame', { n: samples[cited].frame + 1 })}
          </b>
          <p dir="auto">{old.observation}</p>
          <p dir="auto">{old.recommendation}</p>
        </div>
      </div>
      <div className="rc-status">
        <b>{right}</b>
        <Signal report={next ?? previous} />
        <span>
          {!next
            ? tx('rcUnchanged')
            : old.digest === next.digest
              ? tx('rcSame')
              : tx('rcJudge')}
        </span>
      </div>
    </div>
  )
}

function Choices({
  view,
  d,
  close,
}: {
  view: Comparison
  d: Director
  close: () => void
}) {
  const tx = useText()
  const name = useRowName()
  const prefix = useId()
  const layout = useRef<HTMLElement>(null)
  function inspect(id: string) {
    setFocus(id)
    const region = layout.current
    const body = region?.parentElement
    if (region && body && body.scrollTop > 0) {
      region.focus({ preventScroll: true })
      body.scrollTop = 0
    }
  }
  const ids = view.after.map((s) => s.target_id)
  const [focus, setFocus] = useState(
    ids.includes(d.state.focus) ? d.state.focus : ids[0],
  )
  const [included, include] = useState([focus])
  const next = view.after.find((a) => a.target_id === focus)
  const old = view.findings.find((f) => f.target_id === focus)!
  const busy = d.write.isPending
  const hasNew = included.some((id) => ids.includes(id))
  return (
    <>
      <DialogBody>
        <section
          className="rc-layout"
          ref={layout}
          tabIndex={-1}
          aria-label={tx('rcCompare')}
        >
          {view.findings.length > 1 && (
            <div className="rc-quick">
              <SegmentedControl
                size="sm"
                value={focus}
                fullWidth
                onValueChange={setFocus}
                aria-label={tx('rcRail')}
                options={view.findings.map((f, i) => {
                  const row = d.rows.find((r) => r.id === f.target_id)
                  return {
                    value: f.target_id,
                    label: row ? name(row) : tx('daShot', { index: i + 1 }),
                  }
                })}
              />
            </div>
          )}
          <Viewer view={view} old={old} next={next} key={focus} />
          <aside className="rc-options">
            <b>
              {tx('rcRail')} · {tx(view.automatic ? 'rcAuto' : 'rcManual')}
            </b>
            {view.findings.map((f, i) => {
              const id = f.target_id
              const row = d.rows.find((r) => r.id === id)
              const revised = ids.includes(id)
              const eligible = revised || view.retainable.includes(id)
              const title = row ? name(row) : tx('daShot', { index: i + 1 })
              const label = eligible
                ? tx(revised ? 'rcInclude' : 'rcKeep')
                : tx('rcUnresolved')
              return (
                <div key={id} className="rc-choice" data-active={id === focus}>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-pressed={focus === id}
                    aria-label={tx('rcTarget', { name: title })}
                    onClick={() => inspect(id)}
                  >
                    <Eye />
                    {title} · {tx(revised ? 'rcAfter' : 'rcBefore')}
                  </Button>
                  {view.exceptions.includes(id) && (
                    <span>
                      <ShieldCheck />
                      {tx('rcException')}
                    </span>
                  )}
                  {!revised && <Signal report={view.before[i]} />}
                  {eligible && !d.stale ? (
                    <Label htmlFor={prefix + id}>
                      <Checkbox
                        id={prefix + id}
                        disabled={busy}
                        checked={included.includes(id)}
                        aria-label={title + ' · ' + label}
                        onCheckedChange={(value) =>
                          include((prev) =>
                            value
                              ? [...prev, id]
                              : prev.filter((t) => t !== id),
                          )
                        }
                      />
                      {label}
                    </Label>
                  ) : (
                    !eligible && (
                      <span>
                        <CircleDashed />
                        {label}
                      </span>
                    )
                  )}
                </div>
              )
            })}
          </aside>
        </section>
        <Problem reason={d.write.error} dismiss={d.dismiss} />
      </DialogBody>
      <DialogFooter className="rc-footer">
        {!d.stale && <span>{tx(hasNew ? 'rcHint' : 'rcFocus')}</span>}
        <Button variant="outline" disabled={busy} onClick={close}>
          {tx('vqBack')}
        </Button>
        {!d.stale && (
          <Button
            disabled={busy || !hasNew}
            onClick={() => d.comparePreview(view, included, focus)}
          >
            {included.length === 1
              ? tx(included[0] === focus ? 'rcOne' : 'rcOnly')
              : tx('rcPreview', { n: included.length })}
          </Button>
        )}
      </DialogFooter>
    </>
  )
}

export function CompareRepair({
  d,
  detail,
}: {
  d: Director
  detail: MissionDetail
}) {
  const { owner, pid, data } = useSession()
  const tx = useText()
  const [open, setOpen] = useState(false)
  const bid = data.revision.branch_id
  const q = useQuery({
    queryKey: ['creative', owner, 'comparison', pid, bid, detail.mission.id],
    queryFn: ({ signal }) => compareTakes(pid, bid, detail, signal),
    enabled: open,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  })
  return (
    <>
      <Button
        variant="outline"
        onClick={() => {
          d.dismiss()
          setOpen(true)
        }}
        disabled={d.write.isPending}
      >
        <Columns2 />
        {tx('rcCompare')}
      </Button>
      {open && (
        <Dialog
          open
          onOpenChange={(v) => {
            if (!d.write.isPending) setOpen(v)
          }}
        >
          <DialogContent size="2xl" className="rc-dialog" modal>
            <DialogHeader>
              <DialogTitle>{tx('rcCompare')}</DialogTitle>
            </DialogHeader>
            {q.isFetching ? (
              <DialogBody>
                <output>{tx('rcPending')}</output>
              </DialogBody>
            ) : q.isError ? (
              <DialogBody>
                <Problem reason={q.error} />
              </DialogBody>
            ) : (
              q.data && (
                <Choices view={q.data} d={d} close={() => setOpen(false)} />
              )
            )}
          </DialogContent>
        </Dialog>
      )}
    </>
  )
}
