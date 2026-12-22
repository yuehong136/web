import { SKILL_ENTRY } from '@/api/skill-identifiers'
import { versionTag } from './format'
import type { ReactNode } from 'react'
import { ArrowRight, FileText, Focus, Type } from 'lucide-react'
import type { MethodContext, MethodUse } from '@/api/skill-use-contract'
import { skillName, useSkillText } from './model'
import './method.css'

type Operation = Extract<MethodContext, { operation: unknown }>['operation']
type Camera = Extract<Operation, { tool: 'camera/1' }>
export function Flight({ operation }: { operation: Camera }) {
  const tx = useSkillText()
  const boxes = operation.points.map((p) => {
    const w = 30000 / p.zoom,
      h = 16800 / p.zoom
    const x = ((300 - w) * p.x) / 1000 + 2,
      y = ((168 - h) * p.y) / 1000 + 2
    return { ...p, x, y, w, h, cx: x + w / 2, cy: y + h / 2 }
  })
  const first = boxes[0],
    last = boxes.at(-1)!
  return (
    <figure className="mu-flight">
      <svg aria-label={tx('flight')} viewBox="0 0 304 172" fill="none">
        <path
          d="M102 2V170 M202 2V170 M2 58H302 M2 114H302"
          stroke="currentColor"
          opacity=".18"
        />
        {boxes.map((b, i) => (
          <rect
            key={b.at}
            x={b.x}
            y={b.y}
            width={b.w}
            height={b.h}
            rx="3"
            stroke="currentColor"
            strokeWidth={b === last ? 1.9 : 1}
            strokeDasharray={i === 0 ? '4 3' : undefined}
            opacity={i === 0 || b === last ? 1 : 0.32}
          />
        ))}
        <polyline
          points={boxes.map((b) => `${b.cx},${b.cy}`).join(' ')}
          stroke="currentColor"
          strokeWidth="1.5"
        />
        {boxes.map((b) => (
          <circle
            key={b.at}
            fill="currentColor"
            cx={b.cx}
            cy={b.cy}
            r={b === last ? 3.5 : 2}
          />
        ))}
      </svg>
      <div className="mu-key-strip">
        <ol aria-label={tx('timing')}>
          {boxes.map(({ at, zoom }) => (
            <li key={at} aria-label={tx('timed', { at: at / 100, zoom })}>
              <span>{at / 100}%</span>
              <strong>{zoom}%</strong>
            </li>
          ))}
        </ol>
        {operation.hold && (
          <p>
            {tx(operation.hold.edge === 'start' ? 'holdStart' : 'holdEnd', {
              n: operation.hold.frames,
            })}
          </p>
        )}
      </div>
      <figcaption>
        <span>
          {tx('timing')} · {tx('frames', { n: boxes.length })}
        </span>
        <b>
          {first.zoom}% <ArrowRight aria-hidden /> {last.zoom}%
        </b>
      </figcaption>
    </figure>
  )
}
export function MethodReadable({
  value,
  frame,
}: {
  value: MethodContext
  frame?: (camera: Camera) => ReactNode
}) {
  const tx = useSkillText()
  if ('operation' in value) {
    const op = value.operation
    const stage = op.tool === 'camera/1' ? frame?.(op) : null
    return (
      <div className="mu-read">
        {op.tool === 'camera/1' ? (
          stage ? (
            <>
              {stage}
              <details>
                <summary>{tx('flight')}</summary>
                <Flight operation={op} />
              </details>
            </>
          ) : (
            <Flight operation={op} />
          )
        ) : (
          <div className="mu-title-tiles">
            {op.patterns.map((p) => (
              <code key={p} dir="auto">
                {p}
              </code>
            ))}
          </div>
        )}
        <details>
          <summary>{tx('exact')}</summary>
          <pre dir="auto">{JSON.stringify(value, null, 2)}</pre>
        </details>
      </div>
    )
  }
  return (
    <div className="mu-read">
      <strong>{SKILL_ENTRY}</strong>
      <pre dir="auto">{value.instructions}</pre>
      {value.references.map((r) => (
        <div key={r.path}>
          <strong dir="auto">{r.path}</strong>
          <pre dir="auto">{r.text}</pre>
        </div>
      ))}
    </div>
  )
}
export function MethodSet({
  values,
  uses,
  expanded = false,
}: {
  values: MethodContext[]
  uses: MethodUse[]
  expanded?: boolean
}) {
  const tx = useSkillText()
  return (
    <section className="mu-disclosure">
      <strong>
        {tx('disclosure')} · {values.length}
      </strong>
      {values.map((m, i) => {
        const { pin } = uses[i]
        const Icon =
          'operation' in m
            ? m.operation.tool === 'camera/1'
              ? Focus
              : Type
            : FileText
        return (
          <details key={pin.digest + i} open={expanded || undefined}>
            <summary>
              <Icon aria-hidden />
              <bdi>{skillName(tx, pin, m.name)}</bdi> ·{' '}
              {versionTag(pin.version)}
            </summary>
            <small>
              {tx(pin.provider)} · {pin.digest.slice(0, 12)}
            </small>
            <MethodReadable value={m} />
          </details>
        )
      })}
    </section>
  )
}
