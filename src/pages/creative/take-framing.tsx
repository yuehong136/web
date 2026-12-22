import { useId, useRef, type PointerEvent } from 'react'
import { RotateCcw } from 'lucide-react'
import { Tool, useText } from './common'
import type { Subject } from './direction'
import { Picture } from './preview-picture'
import { useSetup } from './shoot-store'
import { aimAt, type Aim } from './take-window'
import './take-framing.css'

// Width and height are fractions of the uncropped plate. Cover crops on at most one axis.
export function cropWindow(subject: Subject, crop: number, aim?: Aim) {
  const { asset, size, clip } = subject
  if (
    !clip ||
    !asset ||
    clip.fit !== 'cover' ||
    !asset.properties.height ||
    !asset.properties.width
  )
    return
  const ratio = asset.properties.width / asset.properties.height
  const visible = size[0] / size[1] / ratio
  if (Math.abs(1 - visible) < 0.01) return
  const width = Math.min(1, visible)
  const height = Math.min(1, 1 / visible)
  const horizontal = width < 1
  const x = ((1 - width) * crop) / 1000
  const y = ((1 - height) * crop) / 1000
  const zoom = (aim?.zoom ?? 100) / 100
  return {
    ratio,
    horizontal,
    x,
    y,
    width,
    height,
    left: x + ((width - width / zoom) * (aim?.x ?? 500)) / 1000,
    top: y + ((height - height / zoom) * (aim?.y ?? 500)) / 1000,
    w: width / zoom,
    h: height / zoom,
  }
}

const percent = (v: number) => v * 100 + '%'
const bounded = (n: number) => Math.round(Math.max(0, Math.min(1000, n)))

export function TakeFraming({
  crop = 500,
  change,
  keys,
}: {
  crop?: number
  change: (crop: number) => void
  keys: Aim[]
}) {
  const tx = useText()
  const hint = useId()
  const source = useSetup((s) => s.source)
  const frame = useSetup((s) => s.range.frame)
  const playing = useSetup((s) => s.playing)
  const drag = useRef<{ id: number; offset: number } | null>(null)
  const area = cropWindow(
    source,
    crop,
    keys.length ? aimAt(keys, frame) : undefined,
  )
  if (!area) return null
  const { horizontal, x, y, width, height, ratio } = area
  const span = horizontal ? width : height
  const start = horizontal ? x : y
  const name = tx(horizontal ? 'xpCropX' : 'xpCropY')
  function move(event: PointerEvent<HTMLInputElement>, down = false) {
    if (down && (!event.isPrimary || event.button !== 0)) return
    const el = event.currentTarget
    const bounds = el.getBoundingClientRect()
    const fraction = horizontal
      ? (event.clientX - bounds.left) / bounds.width
      : (event.clientY - bounds.top) / bounds.height
    if (down) {
      event.preventDefault()
      el.focus({ preventScroll: true })
      el.setPointerCapture(event.pointerId)
      const inside = fraction >= start && fraction <= start + span
      drag.current = {
        id: event.pointerId,
        offset: inside ? fraction - start : span / 2,
      }
    }
    if (!drag.current || drag.current.id !== event.pointerId) return
    const next = bounded((1000 * (fraction - drag.current.offset)) / (1 - span))
    if (next !== crop) change(next)
  }
  return (
    <div className="xp-crop">
      <div className="cs-line">
        <strong>{name}</strong>
        <code>{crop / 10}%</code>
        <Tool
          label={tx('xpCenter')}
          disabled={crop === 500}
          onClick={() => change(500)}
        >
          <RotateCcw />
        </Tool>
      </div>
      <div
        className="xp-locator"
        style={{
          aspectRatio: ratio,
          width: 'min(100%, ' + ratio * 9.25 + 'rem)',
        }}
      >
        {/* eslint-disable-next-line no-restricted-syntax -- A native range covers the entire two-dimensional plate. Input adds a positioned text wrapper and the shared Slider tracks a fixed-size thumb. */}
        <input
          type="range"
          min={0}
          max={1000}
          step={1}
          value={crop}
          aria-label={name}
          aria-describedby={hint}
          aria-valuetext={crop / 10 + '%'}
          aria-orientation={horizontal ? 'horizontal' : 'vertical'}
          onChange={(e) => {
            if (!drag.current) change(e.target.valueAsNumber)
          }}
          onPointerDown={(e) => move(e, true)}
          onPointerMove={(e) => move(e)}
          onLostPointerCapture={() => {
            drag.current = null
          }}
          onPointerCancel={() => {
            drag.current = null
          }}
          onPointerUp={(e) => {
            move(e)
            drag.current = null
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing || e.altKey || e.ctrlKey || e.metaKey)
              return
            const step = e.shiftKey ? 100 : 10
            const values: Record<string, number> = {
              Home: 0,
              End: 1000,
              PageUp: crop - 100,
              PageDown: crop + 100,
              ArrowLeft: crop - step,
              ArrowRight: crop + step,
              ArrowDown: crop + step,
              ArrowUp: crop - step,
            }
            const next = values[e.key]
            if (typeof next !== 'number') return
            e.preventDefault()
            e.stopPropagation()
            change(bounded(next))
          }}
        />
        <div aria-hidden="true">
          <Picture
            asset={source.asset}
            frame={frame + (source.clip?.in_frame ?? 0)}
            playing={playing}
          />
          <span
            style={{
              left: percent(x),
              top: percent(y),
              width: percent(width),
              height: percent(height),
            }}
          />
          <i
            style={{
              left: percent(area.left),
              top: percent(area.top),
              width: percent(area.w),
              height: percent(area.h),
            }}
          />
        </div>
      </div>
      <small id={hint}>{tx('xpCropHelp')}</small>
    </div>
  )
}
