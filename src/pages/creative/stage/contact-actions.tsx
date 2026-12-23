import { Footprints, Hand, Plus, Merge } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { PerformanceTake } from '@/api/creative-performance'
import { useText } from '@/pages/creative/common'
import {
  joinPlant,
  plantFeet,
  plantHand,
  splitPlant,
} from '@/pages/creative/stage/contact-authoring'
import type { Target } from '@/pages/creative/stage/contact-view'
import { free, hold, support } from '@/pages/creative/stage/motion-ops'
import type { Stage } from '@/pages/creative/stage/use-stage'

export function CaptureContact({ s }: { s: Stage }) {
  const tx = useText()
  const { frame, take, frames, scan } = s
  const c = take.contacts
  const feet = !c?.floor
  const side =
    take.prop === 'left' ? 'L' : take.prop === 'right' ? 'R' : undefined
  const hand = !c?.grasp && !!side && frames >= 4
  if (c?.clock || (!feet && !hand) || frames > 144) return null
  const at =
    scan?.take === take && scan.asset === s.source?.asset
      ? scan.positions?.[frame]
      : undefined
  const blocked = !at || !!s.selected || !s.editable || s.playing || s.rest
  const place = (fn: (v: PerformanceTake) => PerformanceTake, p: Target) => {
    if (blocked) return
    s.pause()
    const next = fn(take)
    if (next === take) {
      s.say('pgUnreachableHere')
      return
    }
    if (s.change(fn)) {
      s.pair(false)
      s.guide('none')
      s.anchors.open('pgTouches', p)
      s.track(p.lane === 'grasp' ? (side === 'L' ? 'gripL' : 'gripR') : 'heelL')
    }
  }
  return (
    <div className="pg-stack pg-contact-create">
      <h4>
        {tx('pgStartPins')} · {frame}
      </h4>
      {feet && (
        <>
          <Button
            size="sm"
            variant="outline"
            disabled={blocked || !free(take, support)}
            onClick={() =>
              place((t) => plantFeet(t, at!), { lane: 'L', index: 0 })
            }
          >
            <Footprints />
            {tx('pgPlantFeet')}
          </Button>
          <p className="pg-help">{tx('pgPlantHelp')}</p>
        </>
      )}
      {hand && (
        <>
          <Button
            size="sm"
            variant="outline"
            disabled={
              blocked ||
              !at?.grip ||
              frame < 1 ||
              frame > frames - 3 ||
              !free(take, hold(side))
            }
            onClick={() =>
              place((t) => plantHand(t, at!, frame), {
                lane: 'grasp',
                index: 0,
              })
            }
          >
            <Hand />
            {tx('pgPlaceHand')}
          </Button>
          <p className="pg-help">{tx('pgPickHelp', { last: frames - 3 })}</p>
        </>
      )}
      {(!s.editable || s.selected) && (
        <p className="pg-help">{tx('pgEditFull')}</p>
      )}
    </div>
  )
}

export function StepEdits({
  s,
  point,
  disabled,
}: {
  s: Stage
  point: Target
  disabled: boolean
}) {
  const tx = useText()
  const { lane, index } = point
  if (lane === 'grasp' || s.take.contacts?.clock || disabled) return null
  const split = (v: PerformanceTake) => splitPlant(v, lane, index, s.frame)
  const merge = (v: PerformanceTake) => joinPlant(v, lane, index)
  const able = split(s.current) !== s.current
  const join = index >= 1 && merge(s.current) !== s.current
  return (
    <div className="pg-step-actions">
      <Button
        size="sm"
        variant="outline"
        title={tx('pgLandHelp')}
        disabled={!able || s.playing}
        onClick={() => {
          if (s.change(split)) {
            s.anchors.open('pgTouches', { lane, index: index + 1 })
            s.say('pgSplitDone')
          }
        }}
      >
        <Plus />
        {tx('pgPlantHere')}
      </Button>
      {index >= 1 && (
        <Button
          size="sm"
          variant="ghost"
          disabled={!join || s.playing}
          onClick={() => {
            if (s.change(merge))
              s.anchors.open('pgTouches', { lane, index: index - 1 })
          }}
        >
          <Merge />
          {tx('pgJoinLast')}
        </Button>
      )}
    </div>
  )
}
