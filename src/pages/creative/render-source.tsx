import { useState, useRef, useEffect, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, Crosshair } from 'lucide-react'
import type { Asset, Layer } from '@/api/creative-document'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { centre, placeImage } from './board-geometry'
import { Tool, useText } from './common'
import { Poster } from './media'
import { useSession } from './session'

export type RenderPart = { layer: Layer; asset: Asset }

export function useStripFocus(value: string) {
  const selected = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const node = selected.current
    const strip = node?.parentElement
    if (!node || !strip) return
    const reveal = () => {
      const left = node.offsetLeft
      if (
        left < strip.scrollLeft ||
        left + node.offsetWidth > strip.scrollLeft + strip.clientWidth
      )
        strip.scrollLeft = left - (strip.clientWidth - node.offsetWidth) / 2
    }
    reveal()
    if (typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(reveal)
    watch.observe(strip)
    watch.observe(node)
    return () => watch.disconnect()
  }, [value])
  return selected
}

export function SelectionGuide({
  item,
  dimensions,
  solo,
}: {
  item: RenderPart
  dimensions: [number, number]
  solo: boolean
}) {
  const { layer, asset } = item
  const pivot = layer.pivot ?? centre
  const [w, h] = solo
    ? [asset.properties.width, asset.properties.height]
    : dimensions
  const placed = placeImage({ ...layer, pivot }, [w, h])
  const cx = solo ? (w * pivot.x) / 1000 : placed.x
  const cy = solo ? (h * pivot.y) / 1000 : placed.y
  const x = (layer.x * w) / 1000
  const y = (layer.y * h) / 1000
  const angle = solo ? 0 : pivot.angle
  return (
    <>
      {!solo && (
        <svg className="csr-outline" aria-hidden viewBox={`0 0 ${w} ${h}`}>
          <g transform={`rotate(${angle} ${cx} ${cy})`}>
            <rect
              x={x}
              y={y}
              width={(layer.width * w) / 1000}
              height={(layer.height * h) / 1000}
              vectorEffect="non-scaling-stroke"
            />
          </g>
        </svg>
      )}
      <span
        className="csr-pivot"
        style={{ left: (cx / w) * 100 + '%', top: (cy / h) * 100 + '%' }}
        aria-hidden
      >
        <Crosshair />
      </span>
    </>
  )
}

export function RenderSource({
  proof,
  parts,
  item,
  pick,
  disabled,
}: {
  proof: ReactNode
  parts: RenderPart[]
  item: RenderPart
  pick: (id: string) => void
  disabled: boolean
}) {
  const tx = useText()
  const space = useSession()
  const [view, setView] = useState<'board' | 'solo'>('board')
  const { layer, asset } = item
  const current = parts.indexOf(item)
  const board = space.store.getState().doc.board
  const size = space.caps.formats[board.format]
  const solo = view === 'solo'
  const ratio = solo
    ? asset.properties.width / asset.properties.height
    : size[0] / size[1]
  const pivot = layer.pivot ?? centre
  const focused = useStripFocus(layer.id)
  const move = (delta: number) => {
    const next = parts[(current + delta + parts.length) % parts.length]
    if (next && !disabled) pick(next.layer.id)
  }
  return (
    <section className="csr-stage">
      <header className="csr-toolbar">
        <strong title={asset.name}>
          <bdi>{asset.name}</bdi>
        </strong>
        <SegmentedControl<'board' | 'solo'>
          aria-label={tx('xrSource')}
          size="sm"
          value={view}
          onValueChange={setView}
          options={[
            { value: 'board', label: tx('xrBoard') },
            { value: 'solo', label: tx('xrSolo') },
          ]}
        />
      </header>
      <div className="csr-monitor" data-isolate={solo}>
        <div
          className="csr-sheet"
          style={{
            aspectRatio: ratio,
            width: `min(100cqw, ${100 * ratio}cqh)`,
          }}
        >
          {solo ? (
            <Poster key={asset.id} space={space} asset={asset} detail />
          ) : (
            proof
          )}
          <SelectionGuide item={item} dimensions={size} solo={solo} />
        </div>
      </div>
      <div className="csr-metrics">
        <span>
          {tx('xrPivot')}{' '}
          <bdi>
            {pivot.x / 10}% · {pivot.y / 10}%
          </bdi>
        </span>
        <span>
          {tx('xrAngle')} <bdi>{pivot.angle}°</bdi>
        </span>
      </div>
      <fieldset className="csr-strip" aria-label={tx('xrLayer')}>
        <Tool
          label={tx('xrPrevLayer')}
          onClick={() => move(-1)}
          disabled={disabled || parts.length <= 1}
        >
          <ChevronLeft />
        </Tool>
        <div className="csr-pieces">
          {parts.map((p, i) => (
            <button
              key={p.layer.id}
              type="button"
              ref={i === current ? focused : undefined}
              disabled={disabled}
              title={p.asset.name}
              aria-label={p.asset.name}
              aria-pressed={i === current}
              onClick={() => pick(p.layer.id)}
              onKeyDown={(event) => {
                const k = event.key
                if (
                  event.metaKey ||
                  event.ctrlKey ||
                  event.altKey ||
                  !['ArrowLeft', 'ArrowRight', 'End', 'Home'].includes(k)
                )
                  return
                event.preventDefault()
                event.stopPropagation()
                const target =
                  k === 'Home'
                    ? 0
                    : k === 'End'
                      ? parts.length - 1
                      : (i + (k === 'ArrowLeft' ? -1 : 1) + parts.length) %
                        parts.length
                const next = event.currentTarget.parentElement?.children[target]
                if (next instanceof HTMLButtonElement) {
                  next.focus({ preventScroll: true })
                  pick(parts[target].layer.id)
                }
              }}
            >
              <Poster space={space} asset={p.asset} />
            </button>
          ))}
        </div>
        <Tool
          label={tx('xrNextLayer')}
          onClick={() => move(1)}
          disabled={disabled || parts.length <= 1}
        >
          <ChevronRight />
        </Tool>
      </fieldset>
    </section>
  )
}
