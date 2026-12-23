import { Crosshair } from 'lucide-react'
import type { ContactProof } from '@/api/creative-stage'
import { Button } from '@/components/ui/button'
import { useText } from '@/pages/creative/common'
import {
  locateContact,
  namesForContact,
  type Effector,
} from '@/pages/creative/stage/contact-view'
import type { Stage } from '@/pages/creative/stage/use-stage'
import { useSurfaceProof } from '@/pages/creative/stage/use-surface-proof'

function mm(v: number, precision = 2) {
  if (!v) return '0'
  const min = 10 ** -precision
  if (Math.abs(v) < min) return '<' + min.toFixed(precision)
  return Number(Math.abs(v).toFixed(precision)).toString()
}

type Jump = (lane: Effector, frame: number) => void

function Reading({
  label,
  title,
  value,
  go,
}: {
  label: string
  title: string
  value?: string
  go?: () => void
}) {
  const text = (
    <>
      <span>{label}</span>
      {value && <code className="ml-auto">{value}</code>}
    </>
  )
  if (!go) return <div className="pg-row">{text}</div>
  return (
    <Button
      variant="ghost"
      size="sm"
      title={title}
      aria-label={title}
      className="h-auto min-h-8 w-full justify-start gap-1 px-0.5 text-left text-xs whitespace-normal tabular-nums"
      onClick={go}
    >
      {text}
      <Crosshair aria-hidden className="size-3 shrink-0" />
    </Button>
  )
}

function Soles({ proof, jump }: { proof: ContactProof; jump?: Jump }) {
  const tx = useText()
  const soles = proof.soles
  const sides = (['L', 'R'] as const).filter((k) => soles?.[k])
  if (!soles || !sides.length) return null
  const gap = Math.max(...sides.map((k) => Math.abs(soles[k]!.height_mm)))
  const slide = Math.max(...sides.map((k) => soles[k]!.slide_mm))
  const issue = gap > 1 || slide > 1
  return (
    <details className="pg-details pg-sole-report" open={issue || undefined}>
      <summary>
        <span className={issue ? 'pg-warning' : undefined}>
          {tx('pgSoleTop', { gap: mm(gap), slide: mm(slide) })}
        </span>
      </summary>
      <div className="pg-stack">
        {sides.map((k) => {
          const row = soles[k]!
          const part = tx(namesForContact[k])
          const height = tx(row.height_mm < 0 ? 'pgSoleBelow' : 'pgSoleAbove', {
            mm: mm(row.height_mm),
            f: row.height_frame,
          })
          const shift = tx('pgSoleTravel', {
            mm: mm(row.slide_mm),
            f: row.slide_frame,
          })
          return (
            <div className="pg-synopsis" key={k}>
              <strong>
                {tx('pgSoleData', { part, points: row.points, n: row.samples })}
              </strong>
              <Reading
                label={height}
                title={[tx('pgSeekContact'), part, height].join(' · ')}
                go={jump && (() => jump(k, row.height_frame))}
              />
              <Reading
                label={shift}
                title={[tx('pgSeekContact'), part, shift].join(' · ')}
                go={jump && (() => jump(k, row.slide_frame))}
              />
            </div>
          )
        })}
        <p className="pg-help">{tx('pgSoleExplain')}</p>
      </div>
    </details>
  )
}

export function NativeContacts({
  proof,
  job,
  s,
}: {
  proof: ContactProof
  job: string
  s: Stage
}) {
  const tx = useText()
  const native = useSurfaceProof(s, job)
  const jump: Jump | undefined =
    native && s.take.contacts && !s.active && !s.audition && !s.compare
      ? (lane, frame) => locateContact(s, lane, frame)
      : undefined
  return (
    <>
      {proof.anchors && (
        <div className="pg-synopsis">
          <strong>{tx('pgAnchorNative')}</strong>
          {(['L', 'R', 'grasp'] as const).map((k) => {
            const row = proof.anchors?.[k]
            if (!row) return null
            const part = tx(namesForContact[k])
            const frame = row.worst
            const label = tx('pgContactTime', { part, frame })
            const value = tx('pgAnchorRow', {
              n: row.samples,
              mm: mm(row.max_mm, 4),
            })
            return (
              <Reading
                key={k}
                label={label}
                value={value}
                title={[tx('pgSeekContact'), label, value].join(' · ')}
                go={jump && (() => jump(k, frame))}
              />
            )
          })}
        </div>
      )}
      <Soles proof={proof} jump={jump} />
    </>
  )
}
