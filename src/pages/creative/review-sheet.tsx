import { useEffect, useEffectEvent, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Aperture,
  ChevronLeft,
  ChevronRight,
  ScanEye,
  ZoomIn,
  Images,
} from 'lucide-react'
import { continuity } from '@/api/creative-continuity'
import { shoots } from '@/api/creative-shoots'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogBody,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Tool, useText, Problem } from './common'
import { useSession } from './session'
import { useObjectUrl } from './media'
import { useRowName } from './director-strip'
import { useDirectorSelection } from './use-director-selection'
import { type Director } from './use-director'
import {
  type ReviewSample,
  type SampleRow,
  citationRows,
  previewRows,
} from './review-samples'
import './review-sheet.css'

export function SampleImage({
  item: s,
  caption,
}: {
  item: ReviewSample
  caption: string
}) {
  const { owner, pid } = useSession()
  const tx = useText()
  const origin = s.source
  const key =
    origin.type === 'source'
      ? [origin.revision, s.target]
      : origin.type === 'candidate'
        ? [
            origin.report.shoot_id,
            origin.report.variant,
            origin.report.proxy_digest,
          ]
        : origin.type === 'citation'
          ? [origin.missionId, s.image, origin.sha256]
          : []
  const img = useQuery({
    enabled: origin.type !== 'preview',
    queryKey: [
      'creative',
      owner,
      'review-image',
      pid,
      origin.type,
      ...key,
      s.frame,
    ],
    queryFn: ({ signal }) => {
      switch (origin.type) {
        case 'source':
          return shoots.frame(pid, origin.revision, s.target, s.frame, signal)
        case 'candidate':
          return continuity.frame(pid, origin.report, s.frame, signal)
        case 'citation':
          return continuity.citation(
            pid,
            origin.missionId,
            { image: s.image, sha256: origin.sha256 },
            signal,
          )
        case 'preview':
          return null
      }
    },
    gcTime: 0,
    staleTime: Infinity,
    retry: false,
    refetchOnWindowFocus: false,
  })
  const url = useObjectUrl(img.data ?? undefined)
  const src =
    origin.type === 'preview' ? 'data:image/jpeg;base64,' + origin.jpeg : url
  if (!src)
    return img.isError ? (
      <output>{tx('media_offline')}</output>
    ) : (
      <span>{tx('loadingMedia')}</span>
    )
  return <img src={src} alt={caption} draggable={false} />
}

function useCaption() {
  const name = useRowName()
  const tx = useText()
  return (s: ReviewSample, r: SampleRow['row']) =>
    tx('vqFrameLabel', { name: name(r), kind: tx(s.kind), n: s.frame + 1 })
}

function Enlarge({
  d,
  items,
  sample: s,
}: {
  d: Director
  items: SampleRow[]
  sample: ReviewSample
}) {
  const tx = useText()
  const caption = useCaption()
  const list = items.flatMap((x) => x.samples)
  const row = items.find((x) => x.row.id === s.target)!.row
  const index = list.indexOf(s)
  function jump(direction: number) {
    const next = list[index + direction]
    if (next) d.patch({ cited: next.image })
  }
  const handle = useEffectEvent((e: KeyboardEvent) => {
    if (
      e.altKey ||
      e.ctrlKey ||
      e.metaKey ||
      e.isComposing ||
      e.defaultPrevented
    )
      return
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault()
      jump(e.key === 'ArrowRight' ? 1 : -1)
    }
  })
  useEffect(() => {
    const key = (e: KeyboardEvent) => handle(e)
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [])
  return (
    <Dialog open onOpenChange={(open) => !open && d.patch({ cited: null })}>
      <DialogContent size="lg" className="vq-enlarge" modal>
        <DialogHeader>
          <DialogTitle>
            {tx('vqIndex', { n: s.image })} · {caption(s, row)}
          </DialogTitle>
        </DialogHeader>
        <DialogBody>
          <div className="vq-proof">
            <SampleImage item={s} caption={caption(s, row)} />
          </div>
          <div className="vq-time">
            <Tool
              label={tx('vqPrev')}
              disabled={index === 0}
              onClick={() => jump(-1)}
            >
              <ChevronLeft />
            </Tool>
            <output>
              {s.image} / {list.length} · {row.name}
            </output>
            <Tool
              label={tx('vqNext')}
              disabled={index === list.length - 1}
              onClick={() => jump(1)}
            >
              <ChevronRight />
            </Tool>
          </div>
        </DialogBody>
      </DialogContent>
    </Dialog>
  )
}

function Band({
  d,
  group,
  marked,
}: {
  d: Director
  group: SampleRow
  marked: number[]
}) {
  const name = useRowName()
  const tx = useText()
  const caption = useCaption()
  const { row, samples } = group
  const active = d.focused?.id === row.id
  const el = useDirectorSelection(active, d.state.selectionRequest, false)
  return (
    <article className="vq-band" data-active={active} ref={el}>
      <button
        type="button"
        className="vq-title"
        aria-pressed={active}
        onClick={() => d.locate(row.id)}
      >
        <strong>{name(row)}</strong>
        <span>{row.name}</span>
      </button>
      <div className="vq-images">
        {samples.map((s) => (
          <button
            type="button"
            key={s.image}
            className="vq-tile"
            data-cited={marked.includes(s.image)}
            aria-label={
              tx('vqShowImage', { n: s.image }) + ' · ' + caption(s, row)
            }
            onClick={() => d.patch({ cited: s.image })}
          >
            <span className="vq-shot">
              <SampleImage item={s} caption={caption(s, row)} />
              <ZoomIn aria-hidden="true" />
            </span>
            <span className="vq-label">
              <b>{String(s.image).padStart(2, '0')}</b>
              <span>{tx(s.kind)}</span>
              <small>{tx('vqFrame', { n: s.frame + 1 })}</small>
            </span>
          </button>
        ))}
      </div>
    </article>
  )
}

export function ReviewSheet({
  d,
  items,
  heading,
  extra,
}: {
  d: Director
  items: SampleRow[]
  heading: string
  extra?: ReactNode
}) {
  const tx = useText()
  const active = items
    .flatMap((x) => x.samples)
    .find((x) => x.image === d.state.cited)
  const notes = !d.state.review && d.mission?.proposal?.findings
  const evidence = notes
    ? (notes.find((f) => f.target_id === d.focused?.id)?.evidence ?? [])
    : []
  return (
    <section className="vq-sheet" aria-label={heading}>
      <header>
        <h2>
          <Images aria-hidden="true" />
          {heading}
        </h2>
        {extra}
      </header>
      <div className="da-scroll">
        <div className="vq-contact">
          {items.length === 0 ? (
            <div className="da-empty">
              <ScanEye />
              {tx('vqBegin')}
            </div>
          ) : (
            <>
              <small>{tx(notes ? 'vqHighlights' : 'vqSeekHint')}</small>
              {items.map((group) => (
                <Band
                  d={d}
                  key={group.row.id}
                  group={group}
                  marked={evidence}
                />
              ))}
              <small>{tx('vqEvidenceNote')}</small>
            </>
          )}
        </div>
      </div>
      {!!active && <Enlarge d={d} items={items} sample={active} />}
    </section>
  )
}

export function ReviewMonitor({
  d,
  children,
}: {
  d: Director
  children: ReactNode
}) {
  const tx = useText()
  const { review, remix } = d.state
  const m = d.mission
  if (review?.kind === 'plan' && review.brief.scope.inspect_id) {
    if (d.selected.length !== review.offer.context.slots.length)
      return <Problem reason="mission_unavailable" />
    return (
      <ReviewSheet
        key="preview"
        d={d}
        items={previewRows(d.selected, review.offer)}
        heading={tx('vqStill')}
      />
    )
  }
  if (!review && m?.kind === 'plan' && m.proposal?.findings && !remix) {
    const repair =
      d.steps.find((s) => s.target_id === d.focused?.id) ?? d.steps[0]
    return (
      <ReviewSheet
        key={m.id}
        d={d}
        items={citationRows(d.rows, m)}
        heading={tx('vqEvidence')}
        extra={
          repair &&
          !m.trial_id && (
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                d.patch({
                  remix: true,
                  focus: repair.target_id,
                  grid: false,
                  compare: 'after',
                })
              }
            >
              <Aperture />
              {tx('vqRemix')}
            </Button>
          )
        }
      />
    )
  }
  return children
}
