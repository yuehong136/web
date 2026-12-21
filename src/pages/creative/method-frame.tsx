import { useState } from 'react'
import type { SkillCamera } from '@/api/creative-recipes'
import { Slider } from '@/components/ui/slider'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { Picture } from './preview-picture'
import { aimAt } from './take-window'
import { controls, projectMove } from './skill-model'
import { timecode } from './timeline'
import { useText } from './common'
import type { Row } from './director-model'

/** Same placement coordinates and frame rounding as the editor. No job or remote preview. */
export function MethodFrame({
  row,
  recipe,
}: {
  row: Row
  recipe: SkillCamera
}) {
  const tx = useText()
  const [value, seek] = useState(row.length - 1)
  const [mode, show] = useState<'before' | 'after'>('after')
  const { problem, keys } = projectMove(recipe, controls(), {
    start: 0,
    end: row.length,
  })
  if (problem || !keys.length)
    return <p role="alert">{tx(problem ?? 'skill_fit')}</p>
  const frame = Math.min(row.length - 1, value)
  const aim = aimAt(keys, frame)
  const [w, h] = row.size
  return (
    <div className="flex min-w-0 flex-col gap-space-sm">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-space-xs">
        <bdi className="min-w-0 truncate text-sm">{row.name}</bdi>
        <SegmentedControl<'before' | 'after'>
          size="sm"
          aria-label={tx('skPreview')}
          value={mode}
          onValueChange={show}
          options={[
            { value: 'before', label: tx('skOriginal') },
            { value: 'after', label: tx('skPreview') },
          ]}
        />
      </div>
      <div
        className="relative mx-auto overflow-hidden rounded-radius-lg bg-surface"
        style={{
          aspectRatio: `${w} / ${h}`,
          width: `min(100%,${(29 * w) / h}dvh)`,
        }}
      >
        <Picture
          asset={row.asset}
          frame={frame + (row.clip?.in_frame ?? 0)}
          fit={row.clip?.fit}
          transform={
            mode === 'after'
              ? {
                  transform: `scale(${aim.zoom / 100})`,
                  transformOrigin: `${aim.x / 10}% ${aim.y / 10}%`,
                }
              : undefined
          }
        />
      </div>
      <div className="flex min-w-0 items-center gap-space-sm font-mono text-xs tabular-nums">
        <span className="shrink-0 whitespace-nowrap">
          {timecode(frame).slice(3)}
        </span>
        <Slider
          className="mx-space-xs min-w-0 flex-1"
          aria-label={tx('daFrame')}
          aria-valuetext={timecode(frame)}
          min={0}
          max={row.length - 1}
          value={[frame]}
          onValueChange={([f]) => seek(f)}
        />
        <output className="shrink-0">
          {mode === 'after' ? Math.round(aim.zoom) : 100}%
        </output>
      </div>
    </div>
  )
}
