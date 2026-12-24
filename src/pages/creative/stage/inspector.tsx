import { Curves } from '@/pages/creative/stage/motion-dock'
import { Director } from '@/pages/creative/stage/director'
import { Tasks } from '@/pages/creative/stage/activity'
import { useSubmission } from '@/pages/creative/stage/use-submission'
import { ReturnToDecision } from '@/pages/creative/stage/decision'
import {
  Sparkles,
  Clapperboard,
  Bone,
  Footprints,
  Camera,
  Drama,
  Shirt,
  X,
} from 'lucide-react'
import { Rig, Tracks, Wardrobe } from '@/pages/creative/stage/controls'
import { Tool, useText } from '@/pages/creative/common'
import type { Stage } from '@/pages/creative/stage/use-stage'
import { MoveLibrary } from '@/pages/creative/stage/move-library'
import { TakesEntry, TakesForm } from '@/pages/creative/stage/takes-form'
import { useState } from 'react'
import './inspector.css'
import './production.css'

const tabs = [
  ['pgAgent', Sparkles],
  ['pgMoves', Footprints],
  ['pgAct', Drama],
  ['pgRig', Bone],
  ['pgWardrobe', Shirt],
  ['pgCamera', Camera],
  ['pgWork', Clapperboard],
] as const

export function Inspector({ s }: { s: Stage }) {
  const tx = useText()
  const region = s.selected
  const { dismiss: dismissRef } = s.layout
  const submit = useSubmission(s)
  const work = s.page === 'pgWork'
  const [pairing, setPairing] = useState<string | null>(null)
  const pairUp = () => {
    setPairing(s.id)
    s.visit('pgMoves')
  }
  const entry = <TakesEntry s={s} open={pairUp} />
  const whole = s.page === 'pgWardrobe' || s.page === 'pgRig'
  return (
    <aside className="pg-inspector" aria-label={tx('pgControls')}>
      {s.layout.editor && (
        <section className="pg-sheet" aria-label={tx('pgCurve')}>
          <div className="pg-row">
            <strong>{tx('pgCurve')}</strong>
            <div className="pg-push" />
            <Tool
              ref={dismissRef}
              label={tx('close')}
              onClick={s.layout.closeEditor}
            >
              <X />
            </Tool>
          </div>
          <Curves s={s} />
        </section>
      )}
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
              {tx(
                id === 'pgAgent'
                  ? 'pgDirector'
                  : id === 'pgAct'
                    ? 'pgActShort'
                    : id,
              )}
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
        ) : s.active || s.duo ? (
          (!work || s.deck !== (s.duo?.group ?? s.active?.job.id)) && (
            <ReturnToDecision s={s} />
          )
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
          <Tasks s={s} submit={submit} again={pairUp} />
        ) : s.page === 'pgAgent' ? (
          s.review ? null : (
            <>
              <Director
                s={s}
                brief={s.brief}
                revise={s.revise}
                submit={submit}
              />
              {entry}
            </>
          )
        ) : s.page === 'pgMoves' ? (
          pairing === s.id && !s.review ? (
            <TakesForm s={s} submit={submit} close={() => setPairing(null)} />
          ) : (
            <MoveLibrary s={s} entry={entry} />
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
