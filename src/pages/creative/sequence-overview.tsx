import { useMemo } from 'react'
import { useText } from './common'
import { useDesk } from './session'
import type { Segment } from './timeline'

// Dense cuts share one geometry layer. Keep the time ruler and playhead at
// exact frame coordinates without fetching every poster for a subpixel cut.
export function SequenceOverview({
  items,
  scale,
  zoomTo,
}: {
  items: Segment[]
  scale: number
  zoomTo: () => void
}) {
  const tx = useText()
  const focus = useDesk((s) => s.focus)
  const selected = items.find((x) => x.clip.id === focus)
  const origin = items[0].start
  const width = (items.at(-1)!.end - origin) * scale
  const marks = useMemo(() => {
    const lanes = { placed: '', locked: '', slate: '' }
    for (const item of items) {
      const key = item.clip.locked ? 'locked' : item.asset ? 'placed' : 'slate'
      const x = (item.start - origin) * scale
      const w = Math.max(0.5, item.clip.frames * scale - 0.9)
      lanes[key] += 'M' + x + ' 0h' + w + 'v1h-' + w + 'Z'
    }
    return lanes
  }, [items, origin, scale])
  return (
    <div className="cs-sequence" style={{ left: origin * scale, width }}>
      <svg
        className="cs-overview"
        aria-hidden="true"
        preserveAspectRatio="none"
        viewBox={'0 0 ' + width + ' 1'}
      >
        <path d={marks.placed} fill="var(--color-accent-soft)" />
        <path d={marks.slate} fill="var(--color-fill-pressed)" />
        <path d={marks.locked} fill="var(--color-warning-soft)" />
      </svg>
      {selected && (
        <span
          style={{
            left: (selected.start - origin) * scale,
            width: Math.max(2, selected.clip.frames * scale),
          }}
        />
      )}
      <button
        type="button"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={zoomTo}
      >
        {tx('zoomShot')}
      </button>
    </div>
  )
}
