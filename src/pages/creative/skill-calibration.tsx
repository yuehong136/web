import { Check, Crosshair, RotateCcw } from 'lucide-react'
import type { SkillCamera } from '@/api/creative-recipes'
import { Button } from '@/components/ui/button'
import { Tool, useText } from './common'
import { addEndHold, boundary } from './skill-timing'
import { useSetup } from './shoot-store'
import { seconds } from './take-strip'

// The provider response stays on its receipt. Only this new, unsaved camera
// gets calibrated, so the artist can compare at any frame without a second call.
export function SkillCalibration({
  camera,
  original,
  update,
  select,
}: {
  camera: SkillCamera
  original: SkillCamera
  update: (next: SkillCamera) => void
  select: (n: number) => void
}) {
  const tx = useText()
  const start = useSetup((s) => s.range.start),
    end = useSetup((s) => s.range.end)
  const canPreview = useSetup((s) => !!s.source.clip)
  if (!canPreview || end - start < 3) return null
  const { x, y } = camera.points[camera.points.length - 1]
  const changed = camera.points.findIndex((p) => p.x !== x || p.y !== y)
  const selected = camera.hold?.edge === 'end' ? camera.hold.frames : 0
  const choices = [6, 12, 24]
    .map((frames) => ({
      frames,
      next: addEndHold(camera, { start, end }, frames),
    }))
    .filter((choice) => choice.next)
  return (
    <section className="sk-calibrate" aria-label={tx('skCalibrate')}>
      <div className="cs-line">
        <strong>{tx('skCalibrate')}</strong>
        <small>{tx('skNoCharge')}</small>
        <Tool
          label={tx('skResetProposal')}
          disabled={JSON.stringify(camera) === JSON.stringify(original)}
          onClick={() => {
            update(original)
            select(0)
          }}
        >
          <RotateCcw />
        </Tool>
      </div>
      {choices.length > 0 && (
        <div className="sk-lengths" role="group" aria-label={tx('skHold')}>
          <span>{tx('skHold')}</span>
          {choices.map(({ frames, next }) => (
            <Button
              key={frames}
              variant={selected === frames ? 'default' : 'outline'}
              size="sm"
              aria-pressed={selected === frames}
              onClick={() => {
                if (next) {
                  update(next)
                  select(boundary(next))
                }
              }}
            >
              {tx('skSeconds', { seconds: seconds(frames) })}
            </Button>
          ))}
        </div>
      )}
      {changed < 0 ? (
        <div className="sk-aligned">
          <Check />
          {tx('skFocusSame', { x: x / 10, y: y / 10 })}
        </div>
      ) : (
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            update({
              ...camera,
              points: camera.points.map((p) => ({ ...p, x, y })),
            })
            select(changed)
          }}
        >
          <Crosshair />
          {tx('skFocusLast', { x: x / 10, y: y / 10 })}
        </Button>
      )}
    </section>
  )
}
