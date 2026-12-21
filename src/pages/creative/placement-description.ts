import type { Cut, Preview } from '@/api/creative-document'
import type { Library } from './timeline'
import type { Label } from './common'
import { centre } from './board-geometry'

type Placement = Preview['impact']['placements'][number]
type Text = (key: Label) => string

// Preflight is authoritative about *which* placements changed. Explain those
// changes using the exact before / after cuts that produced this receipt.
export function describePlacement(
  p: Placement,
  library: Library,
  tx: Text,
  from?: Cut,
  to?: Cut,
) {
  const before = library.get(p.before ?? '')?.name
  const after = library.get(p.after ?? '')?.name
  const title =
    p.before === p.after ? before : [before, after].filter(Boolean).join(' → ')
  if (p.track !== 'board' || !from || !to) return title
  const a = from.board.layers.find((l) => l.id === p.id)
  const b = to.board.layers.find((l) => l.id === p.id)
  const name = title || tx((a ?? b)?.kind ?? 'board')
  if (!a || !b) return name
  const start = a.pivot ?? centre,
    end = b.pivot ?? centre
  const changes = []
  if (a.visible !== b.visible) changes.push(tx(b.visible ? 'show' : 'hide'))
  if (a.locked !== b.locked) changes.push(tx(b.locked ? 'lock' : 'unlock'))
  if (start.angle !== end.angle)
    changes.push(start.angle + '° → ' + end.angle + '°')
  if (start.x !== end.x || start.y !== end.y) changes.push(tx('lanPivot'))
  if (a.x !== b.x || a.y !== b.y) changes.push(tx('lanPosition'))
  if (a.width !== b.width || a.height !== b.height)
    changes.push(tx('lanDimension'))
  if (a.fit !== b.fit) changes.push(tx(b.fit))
  if (a.opacity !== b.opacity)
    changes.push(tx('opacity') + ' ' + b.opacity + '%')
  if (from.board.layers.indexOf(a) !== to.board.layers.indexOf(b))
    changes.push(tx('lanOrder'))
  if (a.text !== b.text) changes.push(tx('editText'))
  if (a.color !== b.color) changes.push(tx('color'))
  return [name, ...changes].join(' · ')
}
