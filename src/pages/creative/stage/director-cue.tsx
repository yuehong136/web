import { actions, type ActingCue } from '@/api/creative-stage'
import type { MotionIntent } from '@/api/creative-contacts'
import type { Channel, PerformanceTake } from '@/api/creative-performance'
import { useText } from '@/pages/creative/common'
import { names } from '@/pages/creative/stage/motion-card'
import { Menu, NumberField } from '@/pages/creative/stage/fields'
import { bound } from '@/pages/creative/stage/curves'
import { arms, arrival, hold, support } from '@/pages/creative/stage/motion-ops'

export function cueChoices(
  t: PerformanceTake,
  mode: MotionIntent | undefined,
  allowed: Channel[],
) {
  if (mode !== 'locomotion' && mode !== 'sequence') return []
  const side = t.prop === 'right' ? 'R' : 'L'
  const can = (keys: Channel[]) => keys.every((k) => allowed.includes(k))
  const table =
    can(support) && can(hold(side)) && (t.prop === 'left' || t.prop === 'right')
  return actions.filter((k) => {
    const gait = k === 'walk' || k === 'approach' || k === 'cross'
    if (mode === 'locomotion' && !gait) return false
    if (k === 'collect' || (gait && k !== 'walk'))
      return table && !t.contacts?.clock
    if (k === 'bow') return allowed.includes('bow')
    if (t.contacts?.grasp) return false
    return gait ? can(support) && !t.contacts?.clock : can(arms(side))
  })
}
// A hand reaches for the prop only after the walk, if there is one.
const reachFrom = (
  action: ActingCue['action'],
  frames: number,
  arrive?: number,
) => (action === 'cross' ? arrival(frames, action, arrive) : 0)
export function cueFor(
  action: ActingCue['action'],
  frames: number,
  arrive?: number,
) {
  if (action !== 'collect' && action !== 'cross') return { action }
  const first = reachFrom(action, frames, arrive)
  return {
    action,
    touch: bound(
      first + Math.round((frames - 1 - first) * 0.27),
      first + 2,
      frames - 9,
    ),
  }
}
export function CueHint({ cue }: { cue: ActingCue }) {
  const tx = useText()
  const move = tx(names[cue.action])
  return (
    <p>
      {cue.touch === undefined
        ? tx('pgPinnedAction', { move })
        : tx('pgPinnedBeat', { move, n: cue.touch })}
    </p>
  )
}
export function CueFields({
  items,
  cue,
  revise,
  frames,
}: {
  items: ActingCue['action'][]
  cue?: ActingCue
  revise: (value?: ActingCue) => void
  frames: number
}) {
  const tx = useText()
  const picks: Array<ActingCue['action'] | 'auto'> = ['auto', ...items]
  if (cue && !items.includes(cue.action)) picks.push(cue.action)
  return (
    <>
      <span>{tx('pgCue')}</span>
      <Menu
        label={tx('pgCue')}
        value={cue?.action ?? 'auto'}
        items={picks}
        format={(k) => tx(k === 'auto' ? 'pgCueAuto' : names[k])}
        onChange={(k) => revise(k === 'auto' ? undefined : cueFor(k, frames))}
      />
      {cue?.touch !== undefined && (
        <>
          <span>{tx('pgPinnedTime')}</span>
          <NumberField
            label={tx('pgPinnedTime')}
            value={cue.touch}
            min={reachFrom(cue.action, frames) + 2}
            max={frames - 9}
            commit={(touch) => revise({ ...cue, touch })}
          />
        </>
      )}
    </>
  )
}
