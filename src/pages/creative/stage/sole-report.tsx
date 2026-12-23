import type { ContactProof } from '@/api/creative-stage'
import { useText } from '@/pages/creative/common'

function mm(v: number) {
  if (!v) return '0'
  return Math.abs(v) < 0.01
    ? '<0.01'
    : Number(Math.abs(v).toFixed(2)).toString()
}

export function SoleReport({ proof }: { proof: ContactProof }) {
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
          return (
            <div className="pg-synopsis" key={k}>
              <strong>
                {tx('pgSoleData', {
                  part: tx(k === 'L' ? 'pgPlantL' : 'pgPlantR'),
                  points: row.points,
                  n: row.samples,
                })}
              </strong>
              <div>
                {tx(row.height_mm < 0 ? 'pgSoleBelow' : 'pgSoleAbove', {
                  mm: mm(row.height_mm),
                  f: row.height_frame,
                })}
              </div>
              <div>
                {tx('pgSoleTravel', {
                  mm: mm(row.slide_mm),
                  f: row.slide_frame,
                })}
              </div>
            </div>
          )
        })}
        <p className="pg-help">{tx('pgSoleExplain')}</p>
      </div>
    </details>
  )
}
