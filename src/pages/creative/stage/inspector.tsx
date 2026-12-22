import { useState } from 'react'
import { Director } from '@/pages/creative/stage/director'
import { Tasks } from '@/pages/creative/stage/activity'
import { initialBrief, type Brief } from '@/pages/creative/stage/direction'
import { useSubmission } from '@/pages/creative/stage/use-submission'
import { ReturnToDecision } from '@/pages/creative/stage/decision'
import {
  Sparkles,
  Clapperboard,
  Bone,
  Camera,
  Drama,
  Shirt,
  X,
} from 'lucide-react'
import { Rig, Tracks, Wardrobe } from '@/pages/creative/stage/controls'
import { Tool, useText } from '@/pages/creative/common'
import type { Stage } from '@/pages/creative/stage/use-stage'
import './inspector.css'
import './production.css'

const tabs = [
  ['pgAgent', Sparkles],
  ['pgAct', Drama],
  ['pgRig', Bone],
  ['pgWardrobe', Shirt],
  ['pgCamera', Camera],
  ['pgWork', Clapperboard],
] as const

export function Inspector({ s }: { s: Stage }) {
  const tx = useText()
  const region = s.selected
  const submit = useSubmission(s)
  const [drafts, edit] = useState<Record<string, Brief>>({})
  const brief = drafts[s.id] ?? initialBrief
  const revise = (patch: Partial<Brief>) =>
    edit((old) => ({
      ...old,
      [s.id]: { ...(old[s.id] ?? initialBrief), ...patch },
    }))
  const work = s.page === 'pgWork'
  const whole = s.page === 'pgWardrobe' || s.page === 'pgRig'
  return (
    <aside className="pg-inspector" aria-label={tx('pgControls')}>
      <fieldset className="pg-pages" aria-label={tx('pgControls')}>
        {tabs.map(([id, Icon]) => (
          <button
            type="button"
            key={id}
            title={tx(id)}
            aria-label={tx(id)}
            aria-pressed={id === s.page}
            onClick={() => s.visit(id)}
          >
            <Icon />
            <span className="pg-ellip">
              {tx(id === 'pgAgent' ? 'pgDirector' : id)}
            </span>
          </button>
        ))}
      </fieldset>
      <div
        className="pg-pane"
        key={JSON.stringify([s.page, s.id, work ? s.deck : null])}
      >
        {submit.recovering && (
          <output className="pg-flag">{tx('pgReconciling')}</output>
        )}
        {s.locked ? (
          <p className="pg-flag">{tx('pgReadOnly')}</p>
        ) : s.active ? (
          (!work || s.deck !== s.active.job.id) && <ReturnToDecision s={s} />
        ) : region && !work ? (
          <div className="pg-flag">
            <span>
              {whole
                ? tx('pgRangeCaution')
                : tx('pgScopeActive', {
                    from: region.start,
                    to: region.end - 1,
                  })}
            </span>
            <div className="pg-push" />
            <Tool label={tx('pgAll')} onClick={() => s.mark(null)}>
              <X />
            </Tool>
          </div>
        ) : null}
        {work ? (
          <Tasks s={s} submit={submit} />
        ) : s.page === 'pgAgent' ? (
          s.active ? null : (
            <Director s={s} brief={brief} revise={revise} submit={submit} />
          )
        ) : s.page === 'pgRig' ? (
          <Rig s={s} />
        ) : s.page === 'pgWardrobe' ? (
          <Wardrobe s={s} />
        ) : s.page === 'pgAct' || s.page === 'pgCamera' ? (
          <Tracks s={s} />
        ) : null}
      </div>
    </aside>
  )
}
