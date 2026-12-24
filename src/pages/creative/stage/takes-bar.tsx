import { Columns2, Film, X } from 'lucide-react'
import { sides, type Side } from '@/api/creative-takes'
import { Tool, useText } from '@/pages/creative/common'
import type { Stage } from '@/pages/creative/stage/use-stage'
import { visible, type Duo, type Look } from '@/pages/creative/stage/use-duo'
import './takes.css'

export function takeName(duo: Duo, side: Side) {
  const label = duo.takes[side]?.job.group?.label
  return label ? side + ' · ' + label : side
}

// One row for the original, either take, or both. It stays under the thumb on a phone.
export function TakesBar({ s }: { s: Stage }) {
  const tx = useText()
  const { duo } = s
  if (!duo) return null
  const items: [Look, string, string][] = [
    ['base', '0', tx('pgTakeBase')],
    ...sides.map((k, i): [Look, string, string] => [
      k,
      String(i + 1),
      takeName(duo, k),
    ]),
    ['both', 'C', tx('pgTakeBoth')],
  ]
  return (
    <fieldset className="pg-takes-bar" aria-label={tx('pgTakes')}>
      {items.map(([view, key, label]) => (
        <button
          key={view}
          type="button"
          title={label}
          aria-pressed={duo.view === view}
          aria-keyshortcuts={key}
          disabled={!visible(duo, view)}
          onClick={() => s.look(view)}
        >
          {view === 'base' ? <Film /> : view === 'both' ? <Columns2 /> : null}
          <span className="pg-ellip">{label}</span>
          <kbd>{key}</kbd>
        </button>
      ))}
      <Tool label={tx('pgTakesLeave')} onClick={() => s.preview(null)}>
        <X />
      </Tool>
    </fieldset>
  )
}
