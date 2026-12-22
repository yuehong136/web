import {
  lazy,
  useMemo,
  Suspense,
  useState,
  type CSSProperties,
  type PointerEvent,
} from 'react'
import { ArrowLeftRight, Diamond, Crosshair } from 'lucide-react'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { useSession } from './session'
import { useTake, useSetup } from './shoot-store'
import { useText } from './common'
import { aimAt, type Aim } from './take-window'
import { positionAt } from './skill-timing'
import { Picture } from './preview-picture'
import { TakeStrip, tc } from './take-strip'
import type { Comparison } from './skill-comparison'
import type { motionPreview } from './skill-model'
import type { SkillCamera, SkillRecipe } from '@/api/creative-recipes'

const Board = lazy(() =>
  import('./board').then((m) => ({ default: m.BoardProof })),
)
type Plan = ReturnType<typeof motionPreview>

export function ZoomGraph({
  keys,
  select,
  hold,
}: {
  keys: Aim[]
  select?: (index: number) => void
  hold?: SkillCamera['hold']
}) {
  const draft = useTake()
  const frame = useSetup((s) => s.range.frame)
  return (
    <ZoomPlot
      keys={keys}
      frame={frame}
      hold={hold}
      select={(i) => {
        select?.(i)
        draft.getState().seek(keys[i].at)
      }}
    />
  )
}

export function ZoomPlot({
  keys,
  frame,
  hold,
  select,
}: {
  keys: Aim[]
  frame: number
  hold?: SkillCamera['hold']
  select: (index: number) => void
}) {
  const tx = useText()
  const first = keys[0]?.at ?? 0,
    last = keys[keys.length - 1]?.at ?? 0
  const top = Math.max(120, ...keys.map((k) => k.zoom))
  const y = (zoom: number) => 100 - ((zoom - 100) / (top - 100)) * 100
  const x = (frame: number) => (100 * (frame - first)) / (last - first)
  const line = useMemo(() => {
    if (keys.length < 2) return ''
    return Array.from({ length: last - first + 1 }, (_, i) => {
      const scaled = aimAt(keys, first + i).zoom
      return (
        (100 * i) / (last - first) +
        ',' +
        (100 - ((scaled - 100) / (top - 100)) * 100)
      )
    }).join(' ')
  }, [first, keys, last, top])
  if (keys.length < 2) return null
  return (
    <div className="sk-zoom">
      <div className="cs-line">
        <span>{tx('skCurve')}</span>
        <code>
          {tc(frame)} · {Math.round(aimAt(keys, frame).zoom)}%
        </code>
      </div>
      <div className="sk-graph">
        <svg
          aria-hidden="true"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
        >
          {hold && (
            <rect
              x={hold.edge === 'start' ? 0 : x(last - hold.frames + 1)}
              y={0}
              width={x(first + hold.frames - 1)}
              height={100}
              fill="currentColor"
              opacity=".16"
            />
          )}
          <path
            d="M0 0 H100 M0 50 H100 M0 100 H100"
            stroke="var(--color-line)"
            strokeDasharray="3 4"
            vectorEffect="non-scaling-stroke"
            fill="none"
          />
          <polygon
            points={'0,100 ' + line + ' 100,100'}
            fill="currentColor"
            opacity=".09"
          />
          <polyline
            points={line}
            vectorEffect="non-scaling-stroke"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
          />
          <line
            x1={x(frame)}
            y1={-15}
            x2={x(frame)}
            y2={115}
            stroke="var(--color-fg-subtle)"
            vectorEffect="non-scaling-stroke"
            strokeWidth="1.5"
          />
        </svg>
        {keys.map((k, i) => (
          <button
            key={k.at}
            type="button"
            aria-pressed={frame === k.at}
            aria-label={tx('skKeyInfo', { frame: k.at, zoom: k.zoom })}
            style={{ left: x(k.at) + '%', top: y(k.zoom) + '%' }}
            onClick={() => select(i)}
          >
            <Diamond />
          </button>
        ))}
      </div>
    </div>
  )
}
function Overlay({ aim }: { aim: Aim }) {
  return (
    <span
      className="sk-anchor"
      aria-hidden="true"
      style={{ left: aim.x / 10 + '%', top: aim.y / 10 + '%' }}
    >
      <Crosshair />
    </span>
  )
}
function MovePoint({
  point,
  onPoint,
}: {
  point: Aim
  onPoint: (p: Aim) => void
}) {
  const tx = useText()
  const move = (e: PointerEvent<HTMLButtonElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    if (!box.width || !box.height) return
    const measure = (p: number) =>
      Math.min(1000, Math.max(0, Math.round(p * 1000)))
    onPoint({
      ...point,
      x: measure((e.clientX - box.left) / box.width),
      y: measure((e.clientY - box.top) / box.height),
    })
  }
  return (
    <button
      className="sk-position"
      type="button"
      aria-label={tx('skMoveOne')}
      onPointerDown={(e) => {
        if (!e.isPrimary || e.button !== 0) return
        e.currentTarget.setPointerCapture(e.pointerId)
        move(e)
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) move(e)
      }}
      onClick={(e) => {
        if (!e.detail) onPoint({ ...point, x: 500, y: 500 })
      }}
    >
      <Overlay aim={point} />
    </button>
  )
}
type Display = 'source' | 'reference' | 'preview'
export function SkillStage({
  plan: adjustment,
  crop,
  reference: base,
  proof,
  recipe,
  busy,
  focus,
  editing,
}: {
  plan: Plan
  crop?: number
  proof?: Comparison['screen']
  reference?: { number: number | undefined; plan: Plan }
  recipe: SkillRecipe
  busy: boolean
  focus: boolean
  editing?: {
    point: Aim
    onPoint: (p: Aim) => void
    select: (index: number) => void
  }
}) {
  const tx = useText()
  const { data, caps } = useSession()
  const board = data.revision.document.board
  const source = useSetup((s) => s.source)
  const frame = useSetup((s) => s.range.frame)
  const playing = useSetup((s) => s.playing)
  const pointAt = useSetup(
    (s) => editing && positionAt(editing.point.at, s.range),
  )
  const [screen, choose] = useState<{ mode: Display; recipe?: SkillRecipe }>({
    mode: 'preview',
  })
  const reference = proof?.reference ?? base
  const selected = proof?.mode ?? screen.mode
  const comparing =
    selected === 'reference' &&
    (!!proof || screen.recipe === recipe) &&
    !!reference
  const plan = comparing ? reference.plan : adjustment
  const options: { value: Display; label: string }[] = [
    { value: 'source', label: tx(proof ? 'xpOff' : 'skOriginal') },
  ]
  if (reference)
    options.push({
      value: 'reference',
      label:
        reference.number === undefined
          ? tx('skProposal')
          : tx(proof ? 'xpPrevious' : 'skLiveVersion', { n: reference.number }),
    })
  options.push({
    value: 'preview',
    label: proof ? tx('xpCurrent', { n: proof.current }) : tx('skPreview'),
  })
  const mode =
    selected === 'source' ? 'source' : comparing ? 'reference' : 'preview'
  const current = options.findIndex((o) => o.value === mode)
  const next = options[(current + 1) % options.length]
  const show = (mode: Display) =>
    proof ? proof.change(mode) : choose({ mode, recipe })
  const title = recipe.tool === 'title/1' && plan.fits
  const still = title || !source.asset
  const [w, h] = still ? caps.formats[board.format] : source.size
  const aim = plan.keys.length ? aimAt(plan.keys, frame) : null
  const compare = !!(aim || title)
  const before = mode === 'source' && compare
  const transform =
    aim && !before
      ? {
          transform: 'scale(' + aim.zoom / 100 + ')',
          transformOrigin: aim.x / 10 + '% ' + aim.y / 10 + '%',
        }
      : undefined
  return (
    <main className="cs-direct-view sk-monitor" data-focus={focus}>
      <div className="cs-direct-stage">
        <div className="sk-canopy">
          <span>{source.name}</span>
          {compare ? (
            <SegmentedControl<Display>
              size="sm"
              aria-label={tx('skPreview')}
              value={mode}
              onValueChange={show}
              options={options}
            />
          ) : (
            <span>{tx('skOriginal')}</span>
          )}
          <code>
            {w} × {h}
          </code>
        </div>
        <div className="cs-screen">
          <div
            className="cs-picture cs-working-picture"
            style={{ '--frame-ratio': w / h } as CSSProperties}
          >
            {still ? (
              <Suspense fallback={<output>{tx('loading')}</output>}>
                <Board
                  board={
                    title && !before && plan.caption && !plan.error
                      ? {
                          ...board,
                          layers: board.layers.map((l) =>
                            l.id === source.id
                              ? { ...l, text: plan.caption ?? l.text }
                              : l,
                          ),
                        }
                      : board
                  }
                  zoom={1}
                />
              </Suspense>
            ) : (
              <Picture
                asset={source.asset}
                frame={frame + (source.clip?.in_frame ?? 0)}
                fit={source.clip?.fit}
                playing={playing}
                transform={transform}
                crop={before ? undefined : crop}
              />
            )}
            {before && !proof && aim && !playing && (
              <span
                aria-hidden="true"
                className="sk-window"
                style={{
                  left: ((1 - 100 / aim.zoom) * aim.x) / 10 + '%',
                  top: ((1 - 100 / aim.zoom) * aim.y) / 10 + '%',
                  width: 10000 / aim.zoom + '%',
                  height: 10000 / aim.zoom + '%',
                }}
              />
            )}
            {!comparing &&
            editing &&
            pointAt === frame &&
            !busy &&
            aim &&
            !playing ? (
              <MovePoint {...editing} />
            ) : (
              aim && before && !proof && !playing && <Overlay aim={aim} />
            )}
          </div>
          {compare && (
            <button
              type="button"
              className="sk-toggle"
              aria-label={tx('skToggleView', {
                shown: options[current].label,
                next: next.label,
              })}
              onClick={() => show(next.value)}
            >
              <ArrowLeftRight aria-hidden />
              {options[current].label}
            </button>
          )}
        </div>
      </div>
      {!!source.clip && (
        <TakeStrip
          busy={busy}
          markers={before && proof ? [] : plan.keys}
          onMarker={comparing ? undefined : editing?.select}
        />
      )}
    </main>
  )
}
