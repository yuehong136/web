import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Tool, useText } from './common'
import { Picture } from './preview-picture'
import { timecode } from './timeline'
import type { Atlas, Cast, Seat } from './sequence-model'

export function SequencePair({
  seat,
  map,
  cast,
  jump,
}: {
  seat: Seat
  map: Atlas
  cast?: Cast
  jump: (n: number) => void
}) {
  const tx = useText()
  const repeat = cast && cast.uses.size > 1 && cast.uses.has(seat.index)
  const items = repeat
    ? Array.from(cast.uses.keys(), (i) => map.items[i])
    : map.items
  const at = items.indexOf(seat)
  const pos = at === items.length - 1 ? at - 1 : at
  const left = items[pos]
  const right = items[pos + 1]
  if (!left || !right) return null
  const gap = right.scene - left.scene - 1
  return (
    <div className="sq-diptych" data-appearances={repeat}>
      <div className="sq-pair-title">
        <b>{tx(repeat ? 'sqCompareLooks' : 'sqPair')}</b>
        {repeat && <small>{cast.latest.name}</small>}
        {gap > 0 && <small>{tx('sqGap', { n: gap })}</small>}
        <span />
        <Tool
          label={tx('sqBehind')}
          disabled={pos === 0}
          onClick={() => jump(items[pos - 1].index)}
        >
          <ChevronLeft />
        </Tool>
        <Tool
          label={tx('sqAhead')}
          disabled={pos + 2 >= items.length}
          onClick={() => jump(items[pos + 1].index)}
        >
          <ChevronRight />
        </Tool>
      </div>
      <div className="sq-pair">
        {[left, right].map((item, i) => {
          const frame = repeat
            ? Math.floor((item.clip.frames - 1) / 2)
            : i
              ? 0
              : item.clip.frames - 1
          return (
            <button
              type="button"
              key={item.clip.id}
              onClick={() => jump(item.index)}
              aria-label={tx('sqFocus', { title: item.title })}
            >
              {item.row ? (
                <Picture
                  asset={item.row.asset}
                  fit={item.clip.fit}
                  frame={item.clip.in_frame + frame}
                />
              ) : (
                <span>{tx('sqSlate')}</span>
              )}
              <span className="sq-poster-info">
                <b>
                  {tx('sqShot', { n: item.index + 1 })} ·{' '}
                  {tx(repeat ? 'sqMiddle' : i ? 'sqHead' : 'sqTail')}
                </b>
                <span>{timecode(item.start + frame).slice(3)}</span>
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
