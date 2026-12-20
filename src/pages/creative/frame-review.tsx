import { useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { Slider as Range } from '@base-ui/react/slider'
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeftRight,
  Columns2,
  SplitSquareHorizontal,
} from 'lucide-react'
import type { Preview } from '@/api/creative-document'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { Tool, useText } from './common'
import { useDesk, useSession } from './session'
import './frame-review.css'

type Mode = 'before' | 'wipe' | 'pair' | 'after'

// Each position is a frame, even if both audio lanes and picture change there.
export function ReviewStops({ value }: { value: Preview }) {
  const tx = useText()
  const { store } = useSession()
  const frame = useDesk((s) => s.frame)
  const stops = useMemo(() => {
    const points = new Map<number, string>()
    for (const p of value.impact.placements) {
      if (
        p.start === null ||
        p.change === 'removed' ||
        p.start >= value.impact.duration
      )
        continue
      if (!points.has(p.start) || p.track === 'v1') points.set(p.start, p.id)
    }
    return [...points].sort(([a], [b]) => a - b)
  }, [value])
  if (!stops.length) return null
  const index = stops.findLastIndex(([at]) => at <= frame)
  function seek(i: number) {
    const [start, id] = stops[(i + stops.length) % stops.length]
    store.getState().move(start, id)
  }
  if (stops.length === 1)
    return (
      <Tool label={tx('jumpChange')} onClick={() => seek(0)}>
        <ChevronRight />
      </Tool>
    )
  return (
    <div className="cs-jumps">
      <Tool
        label={tx('previousChange')}
        onClick={() => seek(index < 0 ? -1 : index - 1)}
      >
        <ChevronLeft />
      </Tool>
      <code>
        {index + 1} / {stops.length}
      </code>
      <Tool label={tx('nextChange')} onClick={() => seek(index + 1)}>
        <ChevronRight />
      </Tool>
    </div>
  )
}

interface Comparison {
  beforeLabel?: string
  afterLabel?: string
  tools?: ReactNode
  before?: ReactNode
  after: ReactNode
  previousRatio: number
  ratio: number
}

export function FrameReview({
  tools,
  beforeLabel,
  afterLabel,
  before,
  after,
  previousRatio,
  ratio,
}: Comparison) {
  const tx = useText()
  const aligned = previousRatio === ratio
  const [chosen, choose] = useState<Mode>(aligned ? 'wipe' : 'pair')
  const [edge, drag] = useState(50)
  const mode = before ? chosen : 'after'
  const sizes = {
    '--cs-ratio': ratio,
    '--cs-previous': previousRatio,
  } as CSSProperties
  return (
    <>
      <div className="cs-screen">
        <div className="cs-comparison" data-mode={mode} style={sizes}>
          {mode === 'wipe' ? (
            <div className="cs-picture">
              {after}
              <div
                className="cs-wipe"
                style={{ clipPath: 'inset(0 ' + (100 - edge) + '% 0 0)' }}
              >
                {before}
              </div>
              {edge > 10 && (
                <span className="cs-badge cs-before">
                  {beforeLabel ?? tx('before')}
                </span>
              )}
              {edge < 90 && (
                <span className="cs-badge cs-after">
                  {afterLabel ?? tx('after')}
                </span>
              )}
              <Range.Root<number>
                className="cs-wipe-slider"
                value={edge}
                min={0}
                max={100}
                thumbAlignment="center"
                onValueChange={drag}
              >
                <Range.Control className="cs-wipe-surface">
                  <Range.Track className="cs-wipe-track">
                    <Range.Thumb
                      className="cs-seam"
                      aria-label={tx('wipe')}
                      aria-valuetext={tx('wipePercent', { n: edge })}
                    >
                      <ChevronsLeftRight aria-hidden="true" />
                    </Range.Thumb>
                  </Range.Track>
                </Range.Control>
              </Range.Root>
            </div>
          ) : (
            <>
              {(mode === 'pair' || mode === 'before') && (
                <div className="cs-picture cs-reference">
                  {before}
                  <span className="cs-badge cs-before">
                    {beforeLabel ?? tx('before')}
                  </span>
                </div>
              )}
              {(mode === 'pair' || mode === 'after') && (
                <div className="cs-picture">
                  {after}
                  <span className="cs-badge cs-after">
                    {afterLabel ?? tx('after')}
                  </span>
                </div>
              )}
            </>
          )}
        </div>
      </div>
      <div className="cs-review-modes">
        {before ? (
          <SegmentedControl<Mode>
            aria-label={tx('compareVisual')}
            size="sm"
            value={mode}
            onValueChange={choose}
            options={[
              { value: 'before', label: beforeLabel ?? tx('before') },
              {
                value: 'wipe',
                label: tx('wipeMode'),
                icon: <SplitSquareHorizontal />,
                disabled: !aligned,
              },
              { value: 'pair', label: tx('pairMode'), icon: <Columns2 /> },
              { value: 'after', label: afterLabel ?? tx('after') },
            ]}
          />
        ) : (
          <span>{afterLabel ?? tx('newInterval')}</span>
        )}
        {tools}
      </div>
    </>
  )
}
