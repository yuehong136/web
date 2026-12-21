import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  CircleCheck,
  ScanEye,
  TriangleAlert,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react'
import { continuity } from '@/api/creative-continuity'
import type { Checked } from '@/api/creative-evidence'
import { shooting, type Shoot } from '@/api/creative-shoots'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogTitle,
  DialogHeader,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { MutationErrorFeedback } from '@/lib/mutation-error-feedback'
import { useText, Problem, Tool } from './common'
import { useSession } from './session'
import { useObjectUrl } from './media'
import { timecode } from './timeline'
import './take-inspection.css'

const names = {
  black: 'vqBlack',
  white: 'vqWhite',
  flat: 'vqFlat',
  freeze: 'vqFreeze',
  jump: 'vqJump',
  flash: 'vqFlash',
  length: 'vqLength',
} as const
export function useFrameBlob(r: Checked, at: number) {
  const { pid, owner } = useSession()
  return useQuery({
    queryKey: [
      'creative',
      owner,
      'frame',
      pid,
      r.shoot_id,
      r.variant,
      r.proxy_digest,
      at,
    ],
    queryFn: ({ signal }) => continuity.frame(pid, r, at, signal),
    refetchOnWindowFocus: false,
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
  })
}
function FrameCurve({
  report: r,
  frame,
  seek,
}: {
  report: Checked
  frame: number
  seek: (n: number) => void
}) {
  const tx = useText()
  const curve = r.curve
  const toX = (n: number) => ((n + 0.5) / r.frames) * 100
  return (
    <div className="vq-curve">
      <div className="vq-time">
        <b>{tx('vqBrightness')}</b>
        <code>{timecode(frame).slice(3)}</code>
        <span>{tx('vqFrame', { n: frame + 1 })}</span>
      </div>
      <div className="vq-scale">
        <svg
          width="100%"
          height="40"
          viewBox="0 0 100 40"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {r.flags.map((f) => (
            <rect
              key={f.kind}
              x={(100 * f.at) / r.frames}
              y={0}
              width={Math.max(0.6, ((f.end - f.at) * 100) / r.frames)}
              height={40}
            />
          ))}
          <polyline
            points={curve
              .map(
                (v, i) =>
                  (i * 100) / Math.max(1, curve.length - 1) +
                  ',' +
                  (36 - (v / 255) * 32),
              )
              .join(' ')}
            vectorEffect="non-scaling-stroke"
          />
          <line
            x1={toX(frame)}
            x2={toX(frame)}
            y1={0}
            y2={40}
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        {r.frames > 1 && (
          <Input
            type="range"
            aria-label={tx('vqSeek')}
            className="border-0 p-0"
            min={0}
            max={r.frames - 1}
            value={frame}
            aria-valuetext={tx('vqFrame', { n: frame + 1 })}
            onChange={(e) => seek(e.target.valueAsNumber)}
          />
        )}
      </div>
    </div>
  )
}
function CheckedTake({ r }: { r: Checked }) {
  const tx = useText()
  const [at, seek] = useState(r.flags[0]?.at ?? Math.floor((r.frames - 1) / 2))
  const requested = useDebouncedValue(at, 100)
  const img = useFrameBlob(r, requested)
  const url = useObjectUrl(requested === at ? img.data : undefined)
  return (
    <div className="vq-checked">
      <div className="vq-time">
        <strong>{tx('vqFrames', { n: r.frames })}</strong>
        <small>
          {r.flags.length
            ? tx('vqTimeline', { actual: r.frames, expected: r.expected })
            : tx('vqNoFlag')}
        </small>
      </div>
      <div className="vq-image">
        {url ? (
          <img src={url} alt={tx('vqFrame', { n: at + 1 })} />
        ) : requested === at && img.isError ? (
          <Problem reason={img.error} />
        ) : (
          <output>{tx('loading')}</output>
        )}
      </div>
      <div className="vq-step">
        <Tool
          label={tx('daPrev')}
          disabled={at === 0}
          onClick={() => seek(at - 1)}
        >
          <ChevronLeft />
        </Tool>
        <FrameCurve report={r} frame={at} seek={seek} />
        <Tool
          label={tx('daNext')}
          disabled={at === r.frames - 1}
          onClick={() => seek(at + 1)}
        >
          <ChevronRight />
        </Tool>
      </div>
      {r.flags.length > 0 && (
        <div className="vq-flags">
          {r.flags.map((f) => (
            <Button
              size="sm"
              key={f.kind}
              variant={at >= f.at && at < f.end ? 'secondary' : 'outline'}
              onClick={() => seek(f.at)}
            >
              <TriangleAlert />
              {tx(names[f.kind])} ·{' '}
              {f.end === f.at + 1
                ? tx('vqFrame', { n: f.at + 1 })
                : tx('vqTo', { from: f.at + 1, to: f.end })}
            </Button>
          ))}
        </div>
      )}
      <small>{tx('vqSignalHint')}</small>
    </div>
  )
}
function Recheck({ r, index }: { r: Shoot; index: number }) {
  const { owner, pid } = useSession()
  const cache = useQueryClient()
  const tx = useText()
  const request = useMutation({
    mutationKey: ['creative', owner, 'recheck', pid, r.id, index],
    retry: false,
    gcTime: 0,
    networkMode: 'always',
    meta: { errorFeedback: MutationErrorFeedback.Local },
    mutationFn: () =>
      continuity.check(
        pid,
        r.id,
        index,
        r.items[index].asset_id!,
        r.scope.direction.target_id,
      ),
    onSuccess: () =>
      Promise.all(
        ['shoots', 'missions'].map((k) =>
          cache.invalidateQueries({ queryKey: ['creative', owner, k, pid] }),
        ),
      ),
  })
  return request.data ? (
    <CheckedTake r={request.data} />
  ) : (
    <div className="vq-checked">
      <Problem reason={request.error} />
      <p>{tx('vqAlert')}</p>
      <Button
        disabled={request.isPending || shooting(r)}
        loading={request.isPending}
        onClick={() => request.mutate()}
      >
        {tx('vqRun')}
      </Button>
    </div>
  )
}
export function TakeInspection({
  r,
  index,
  name,
}: {
  r: Shoot
  index: number
  name?: string
}) {
  const { caps } = useSession()
  const tx = useText()
  const [open, set] = useState(false)
  const item = r.items[index]
  const report = item?.inspection
  if (!caps.sequence || !item?.asset_id || item.state !== 'complete')
    return null
  const checked = report?.status === 'checked' ? report : null
  const summary = checked
    ? tx('vqFrames', { n: checked.frames }) +
      ' · ' +
      (checked.flags.length
        ? tx('vqFlagged', { n: checked.flags.length })
        : tx('vqNoFlag'))
    : tx(report ? 'vqUnavailable' : 'vqNotReady')
  return (
    <>
      <button
        type="button"
        className="vq-chip"
        aria-label={tx('vqProof') + ' · ' + (name ?? '') + ' ' + summary}
        title={summary}
        data-attention={!!checked?.flags.length}
        onClick={() => set(true)}
      >
        {!checked ? (
          <ScanEye />
        ) : checked.flags.length ? (
          <TriangleAlert />
        ) : (
          <CircleCheck />
        )}
        <span>{summary}</span>
      </button>
      {open && (
        <Dialog open onOpenChange={set}>
          <DialogContent size="md" modal>
            <DialogHeader>
              <DialogTitle>
                {tx('vqStatus')}
                {name ? ' · ' + name : ''}
              </DialogTitle>
            </DialogHeader>
            <DialogBody>
              {checked ? (
                <CheckedTake r={checked} />
              ) : (
                <Recheck r={r} index={index} />
              )}
            </DialogBody>
          </DialogContent>
        </Dialog>
      )}
    </>
  )
}
