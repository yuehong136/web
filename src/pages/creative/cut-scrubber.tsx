import type { CSSProperties } from 'react'
import { useStore } from 'zustand'
import { Button } from '@/components/ui/button'
import { useText } from './common'
import { inSpan, type ScreenStore, type Span } from './screening-model'
import { timecode } from './timeline'

type Props = { store: ScreenStore; span: Span }

export function CutScrubber({ store, span }: Props) {
  const tx = useText()
  const { seek } = store.getState()
  const { start, end } = span
  const frame = useStore(store, (s) => (inSpan(s.frame, span) ? s.frame : null))
  const position = frame ?? start
  const label = tx('rvScrubCut')
  return (
    <span className="rv-local-seek">
      {/* eslint-disable-next-line no-restricted-syntax -- One native range scrubs both tracks of the enlarged cut, with a thumb exactly one frame wide. */}
      <input
        type="range"
        min={start}
        max={end - 1}
        step={1}
        value={position}
        aria-label={label}
        aria-valuetext={timecode(position)}
        title={label}
        style={
          { '--rv-frame-width': 100 / (end - start) + '%' } as CSSProperties
        }
        onChange={(event) => seek(event.currentTarget.valueAsNumber)}
        onClick={(event) => {
          // Clicking the current thumb produces no change event. Still stop
          // a loop or return from a frame outside of this local window.
          const s = store.getState()
          if (s.playing || !inSpan(s.frame, span))
            seek(event.currentTarget.valueAsNumber)
        }}
        onKeyDown={(event) => {
          if (event.key === 'Home' || event.key === 'End') {
            event.preventDefault()
            seek(event.key === 'Home' ? start : end - 1)
          }
        }}
      />
    </span>
  )
}

// A changed span is half-open. Never offer an absent frame or two buttons
// for the same frame, including when the change touches an end of the reel.
export function CutEdges({ store, span }: Props) {
  const tx = useText()
  const { frames, seek } = store.getState()
  const { start, end } = span
  const active = useStore(store, (s) =>
    [start - 1, start, end - 1, end].includes(s.frame) ? s.frame : null,
  )
  const edge = (n: number, label: string) => {
    if (n < 0 || n >= frames) return null
    const title = label + ' · ' + timecode(n)
    return (
      <Button
        type="button"
        title={title}
        aria-current={active === n ? 'true' : undefined}
        variant="outline"
        size="sm"
        onClick={() => seek(n)}
      >
        <span>{label}</span>
        <code>{n}</code>
      </Button>
    )
  }
  return (
    <fieldset className="rv-cut-edges" aria-label={tx('rvEdges')}>
      {edge(start - 1, tx('rvBeforeCut'))}
      {edge(start, tx(end - start === 1 ? 'rvHere' : 'rvFirstCut'))}
      {end - start > 1 && edge(end - 1, tx('rvLastCut'))}
      {edge(end, tx('rvAfterCut'))}
    </fieldset>
  )
}
