import { memo } from 'react'
import type { Movement } from '@/api/creative-performance'
import type { ActingScore } from '@/api/creative-stage'
import { emptyTake, evaluate } from '@/pages/creative/stage/curves'
import { Footprints, Hand, Orbit } from 'lucide-react'
import { useText } from '@/pages/creative/common'

export const names = {
  approach: 'pgApproach',
  collect: 'pgCollect',
  cross: 'pgCross',
  walk: 'pgWalk',
  bow: 'pgBow',
  salute: 'pgSalute',
  offer: 'pgOffer',
  guard: 'pgGuard',
} as const
type Move = ActingScore['action']
type Point = [number, number]
type Angles = [number, number, number, number, number]
// Small pose glyphs. Project moves sample their actual controls, not an unrelated poster.
const samples: Record<Move, Angles> = {
  approach: [7, -8, 24, 5, 6],
  collect: [13, 26, 64, 0, 6],
  cross: [12, 29, 52, 30, 19],
  walk: [5, -19, 20, 37, 20],
  bow: [33, -18, 12, 0, 4],
  salute: [3, 42, 114, 0, 4],
  offer: [-4, 38, 61, 0, 8],
  guard: [8, 30, 110, 21, 27],
}
function line([x, y]: Point, length: number, a: number): Point {
  return [
    x + Math.sin((a * Math.PI) / 180) * length,
    y + Math.cos((a * Math.PI) / 180) * length,
  ]
}
function Figure({ angles, other }: { angles: Angles; other?: Angles }) {
  const [bow, lift, bend, stride, knee] = angles
  const hip: Point = [0, 34],
    chest = line(hip, 16, 180 - bow)
  const head = line(chest, 8, 180 - bow)
  const high: Point = [chest[0] + 2, chest[1]],
    back: Point = [chest[0] - 2, chest[1]]
  const elbow = line(high, 10, lift - bow),
    hand = line(elbow, 10, lift - bow + bend)
  const z = other ?? [0, -lift - 8, 17, -stride / 2, 9]
  const trailing = line(back, 10, z[1] - bow),
    rear = line(trailing, 10, z[1] - bow + z[2])
  const front = line(hip, 12, stride),
    left = line(front, 12, stride - knee)
  const behind = line(hip, 12, z[3]),
    right = line(behind, 12, z[3] - z[4])
  return (
    <g
      fill="none"
      stroke="currentColor"
      strokeWidth="3.3"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path
        opacity=".56"
        d={`M${back} L${trailing} ${rear} M${hip} L${behind} ${right} h4`}
      />
      <path d={`M${hip} L${chest}`} strokeWidth="6.4" />
      <path d={`M${chest} L${head}`} />
      <circle
        cx={head[0]}
        cy={head[1]}
        r="4.6"
        fill="currentColor"
        stroke="none"
      />
      <path d={`M${high} L${elbow} ${hand} M${hip} L${front} ${left} h4`} />
      <circle
        cx={hand[0]}
        cy={hand[1]}
        r="2.6"
        fill="var(--pg-track)"
        stroke="none"
      />
    </g>
  )
}
export const ContactIcons = memo(function ContactIcons({
  move,
}: {
  move: Movement
}) {
  const tx = useText()
  return (
    <>
      {move.contacts?.floor && <Footprints aria-label={tx('pgClipFoot')} />}
      {move.contacts?.grasp &&
        (move.contacts.grasp.start === move.contacts.grasp.end ? (
          <Orbit
            aria-label={tx(
              move.contacts.grasp.end ? 'pgHoldGrip' : 'pgHeldGrip',
            )}
          />
        ) : (
          <Hand aria-label={tx('pgClipHand')} />
        ))}
    </>
  )
})
export const PoseStrip = memo(function PoseStrip({
  move,
}: {
  move: Move | Movement
}) {
  const saved = typeof move !== 'string'
  const take = saved ? { ...emptyTake(move.frames), ...move } : null
  const a = typeof move === 'string' ? samples[move] : null
  const step =
    typeof move === 'string' && ['approach', 'cross', 'walk'].includes(move)
  return (
    <svg
      width="110"
      height="63"
      viewBox="0 0 110 68"
      aria-hidden="true"
      className="pg-pose-strip"
    >
      <path
        stroke="currentColor"
        strokeOpacity=".18"
        d="M8 61h94M55 2v3M55 59v4"
      />
      {[0, 1, 2].map((n) => {
        const p =
          take && evaluate(take, (take.frames - 1) * [0.12, 0.51, 0.91][n])
        const f = [0.25, 0.6, 1][n]
        const main: Angles = p
          ? [p.bow, p.liftL, p.bendL, p.strideL, p.kneeL]
          : a
            ? [
                a[0] * f,
                a[1] * f,
                a[2] * f,
                step && n === 1 ? -26 : a[3] * f,
                step && n === 1 ? 26 : a[4] * f,
              ]
            : [0, 0, 0, 0, 0]
        return (
          <g
            key={n}
            transform={`translate(${[19, 49, 78][n]},0)`}
            opacity={[0.2, 0.46, 1][n]}
          >
            <Figure
              angles={main}
              other={
                p ? [p.bow, p.liftR, p.bendR, p.strideR, p.kneeR] : undefined
              }
            />
          </g>
        )
      })}
    </svg>
  )
})
