import { Bone, Camera, Drama, Shirt, X } from 'lucide-react'
import { Rig, Tracks, Wardrobe } from '@/pages/creative/stage/controls'
import { Tool, useText } from '@/pages/creative/common'
import type { Stage } from '@/pages/creative/stage/use-stage'
import './inspector.css'

const tabs = [
  ['pgAct', Drama],
  ['pgRig', Bone],
  ['pgWardrobe', Shirt],
  ['pgCamera', Camera],
] as const

export function Inspector({ s }: { s: Stage }) {
  const tx = useText()
  const region = s.selected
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
            <span className="pg-ellip">{tx(id)}</span>
          </button>
        ))}
      </fieldset>
      <div className="pg-pane" key={s.page}>
        {s.locked ? (
          <p className="pg-flag">{tx('pgReadOnly')}</p>
        ) : s.active ? (
          <p className="pg-flag">{tx('pgCurrentPick')}</p>
        ) : region ? (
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
        {s.page === 'pgRig' ? (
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
