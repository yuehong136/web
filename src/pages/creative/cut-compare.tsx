import { useEffect, useMemo, useState } from 'react'
import { useStore } from 'zustand'
import { ChevronLeft, ChevronRight, Repeat, Square } from 'lucide-react'
import type { Delta } from '@/api/creative-team'
import { Button } from '@/components/ui/button'
import { Tool, useText } from './common'
import { CutEdges, CutScrubber } from './cut-scrubber'
import { cutWindows, withHandles } from './cut-windows'
import { stamp, type ScreenStore, type Span } from './screening-model'

function CutCursor({ store, window }: { store: ScreenStore; window: Span }) {
  const frame = useStore(store, (s) => s.frame)
  if (frame < window.start || frame >= window.end) return null
  return (
    <u
      style={{
        left:
          (100 * (frame - window.start + 0.5)) / (window.end - window.start) +
          '%',
      }}
    />
  )
}

type Parts = {
  items: Delta['items']
  frames: number
  other: number
  store: ScreenStore
}
function CutMap({
  items,
  frames,
  other,
  focus,
  store,
}: Parts & { focus: Span }) {
  const tx = useText()
  const window = withHandles(focus, frames)
  const length = window.end - window.start
  const pct = (n: number) => (100 * n) / length + '%'
  return (
    <span className="rv-cut-map">
      {(['before', 'after'] as const).map((side) => (
        <span key={side} aria-hidden>
          {tx(side === 'before' ? 'rvSideA' : 'rvSideB')}
          <span>
            <i
              style={{
                width: pct(
                  side === 'before'
                    ? Math.max(0, other - window.start)
                    : length,
                ),
              }}
            />
            {items.map((item, i) => {
              const start = item[side]
              if (start === null) return null
              const width = side === 'before' ? item.old_frames : item.frames
              if (start >= window.end || start + width <= window.start)
                return null
              return (
                <b
                  key={item.id}
                  data-shade={i % 2}
                  style={{ left: pct(start - window.start), width: pct(width) }}
                />
              )
            })}
            <em
              style={{
                left: pct(focus.start - window.start),
                width: pct(focus.end - focus.start),
              }}
            />
            <CutCursor store={store} window={window} />
          </span>
        </span>
      ))}
      <CutScrubber span={window} store={store} />
    </span>
  )
}

export function CutCompare({
  items,
  store,
  other,
}: {
  items: Delta['items']
  store: ScreenStore
  other: number
}) {
  const tx = useText()
  const { frames, seek, preview } = store.getState()
  const previewing = useStore(store, (s) => !!s.spot)
  const spans = useMemo(() => cutWindows(items, frames), [items, frames])
  const [index, pick] = useState(0)
  useEffect(
    () => () => {
      const s = store.getState()
      if (s.spot) s.seek(s.frame)
    },
    [store],
  )
  const focus = spans[index]
  if (!focus) return null
  const go = (i: number) => {
    pick(i)
    seek(spans[i].start)
  }
  const time = stamp(focus)
  return (
    <section className="rv-cuts" aria-label={tx('rvCuts')}>
      <div className="rv-row">
        <strong>{tx('rvCuts')}</strong>
        {spans.length > 1 && (
          <>
            <Tool
              label={tx('rvPrevCut')}
              disabled={!index}
              onClick={() => go(index - 1)}
            >
              <ChevronLeft />
            </Tool>
            <small>
              {index + 1} / {spans.length}
            </small>
            <Tool
              label={tx('rvNextCut')}
              disabled={index + 1 >= spans.length}
              onClick={() => go(index + 1)}
            >
              <ChevronRight />
            </Tool>
          </>
        )}
      </div>
      <CutMap
        store={store}
        items={items}
        frames={frames}
        other={other}
        focus={focus}
      />
      <button
        type="button"
        className="rv-find-cut"
        aria-label={tx('rvFindCut', { time })}
        title={tx('rvFindCut', { time })}
        onClick={() => go(index)}
      >
        <span aria-live="polite">
          <code>{time}</code>
          <small>{tx('frames', { n: focus.end - focus.start })}</small>
        </span>
      </button>
      <CutEdges span={focus} store={store} />
      <Button
        size="sm"
        variant="outline"
        aria-pressed={previewing}
        onClick={() => {
          if (previewing) seek(store.getState().frame)
          else preview(withHandles(focus, frames))
        }}
      >
        {previewing ? <Square /> : <Repeat />}
        {tx(previewing ? 'rvStopCut' : 'rvPlayCut')}
      </Button>
    </section>
  )
}
