import { useId } from 'react'
import { sameFraming, type SkillCamera } from '@/api/creative-recipes'
import { cameraOffsets, mappedFrames } from '@/api/creative-offsets'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Slider } from '@/components/ui/slider'
import { getCurrentLanguage } from '@/locales/i18n'
import { useText } from './common'
import { ZoomPlot } from './skill-zoom'
import './skill-kit-frames.css'

// The length of a constant ending can exceed the explicit hold reservation.
// Look at the authored poses, never infer motion from zoom alone.
export function fixedTail(keys: SkillCamera['points']) {
  const end = keys.length - 1
  let first = end
  while (first > 0 && sameFraming(keys[first - 1], keys[end])) first--
  if (first === end) return
  const last = keys[end].at
  return { first: keys[first].at, last, n: last - keys[first].at + 1 }
}

export function closestDuration(recipe: SkillCamera, frames: number) {
  for (let i = 0; i <= 286; i++) {
    if (frames + i <= 288 && mappedFrames(recipe, frames + i)) return frames + i
    if (frames - i >= 2 && mappedFrames(recipe, frames - i)) return frames - i
  }
  return undefined
}

export interface PreviewValues {
  value: string
  change: (n: string) => void
  selected?: number
  select: (idx: number) => void
}

export function FramePreview({
  recipe,
  value,
  change,
  selected,
  select,
}: PreviewValues & { recipe: SkillCamera }) {
  const tx = useText()
  const inputId = useId()
  const index =
    selected ?? (recipe.hold?.edge === 'start' ? 1 : recipe.points.length - 2)
  const n = Number(value)
  const ok = Number.isInteger(n) && n >= 2 && n <= 288
  const frames = ok ? mappedFrames(recipe, n) : null
  const coords =
    frames && recipe.points.map((p, i) => ({ ...p, at: frames[i] }))
  const point = coords?.[index]
  const tail = coords && fixedTail(coords)
  const suggestion = !frames && ok ? closestDuration(recipe, n) : undefined
  const overlaps = suggestion
    ? cameraOffsets(recipe, n - 1)?.filter((at, i, keys) => at === keys[i - 1])
    : undefined
  const { hold } = recipe
  const label = tx('xpTrySpan')
  const duration = tx('skDuration', {
    frames: n,
    secs: Number((n / 24).toFixed(2)),
  })
  return (
    <div className="xp-map">
      <div className="xp-map-top">
        <Label htmlFor={inputId}>
          {label}
          <Input
            id={inputId}
            inputSize="sm"
            type="number"
            inputMode="numeric"
            min={2}
            max={288}
            step={1}
            value={value}
            aria-label={label}
            aria-invalid={!ok}
            onChange={(e) => change(e.target.value)}
          />
        </Label>
        <span>
          {ok
            ? tx('skSeconds', { seconds: Number((n / 24).toFixed(2)) }) + ' · '
            : ''}
          {tx('fpsValue', { n: 24 })}
        </span>
      </div>
      <Slider
        aria-label={label}
        aria-valuetext={ok ? duration : tx('xpRejected')}
        min={2}
        max={288}
        step={1}
        value={[ok ? n : n > 288 ? 288 : 2]}
        onValueChange={([v]) => change(String(v))}
      />
      {coords && point ? (
        <>
          <ZoomPlot
            keys={coords}
            frame={point.at}
            hold={hold}
            select={select}
          />
          <div className="xp-map-row">
            <span>{tx('skPosition')}</span>
            {coords.map((pt, i) => (
              <Button
                variant={i === index ? 'default' : 'outline'}
                type="button"
                size="sm"
                key={i}
                aria-pressed={i === index}
                onClick={() => select(i)}
              >
                {pt.at}
              </Button>
            ))}
          </div>
          <div className="xp-map-foot">
            <span>{tx('xpPtFocus', { x: point.x / 10, y: point.y / 10 })}</span>
            {hold && (
              <span>
                {tx(hold.edge === 'start' ? 'skLockedIn' : 'skLockedOut')} ·{' '}
                {tx('xpSpan', { n: hold.frames })}
              </span>
            )}
          </div>
          <output className="xp-tail">
            {tail ? tx('xpTailFixed', tail) : tx('xpTailChanges')}
          </output>
        </>
      ) : (
        <div className="xp-map-issue">
          <output>
            {!ok
              ? tx('xpRejected')
              : !suggestion
                ? tx('xpNoFits')
                : hold && n <= hold.frames
                  ? tx('skill_hold_fit')
                  : overlaps?.length
                    ? tx('xpOverlaps', {
                        frames: new Intl.ListFormat(getCurrentLanguage(), {
                          style: 'short',
                        }).format([...new Set(overlaps)].map(String)),
                      })
                    : tx('skill_collision')}
          </output>
          {suggestion && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => change(String(suggestion))}
            >
              {tx('xpFitAt', { n: suggestion })}
            </Button>
          )}
        </div>
      )}
    </div>
  )
}
