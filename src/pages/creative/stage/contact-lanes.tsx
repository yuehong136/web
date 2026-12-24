import { Spline, Footprints, Hand } from 'lucide-react'
import type { CSSProperties } from 'react'
import { Tool, useText } from '@/pages/creative/common'
import { FPS } from '@/pages/creative/timeline'
import {
  contactBlocks,
  matching,
  namesForContact,
  pickContact,
  type Effector,
  type ContactBlock,
} from '@/pages/creative/stage/contact-view'
import type { Stage } from '@/pages/creative/stage/use-stage'
import './contact-lanes.css'

const order: Effector[] = ['L', 'R', 'grasp']
const span = (from: number, to: number, frames: number): CSSProperties => ({
  left: (from * 100) / frames + '%',
  width: ((to - from) * 100) / frames + '%',
})

export function ContactLanes({ s, curves }: { s: Stage; curves: () => void }) {
  const tx = useText()
  const { take, frames, frame, selected } = s
  // Two takes share their contacts, so there is no earlier position to show.
  const reference = s.duo ? undefined : s.reference
  if (!take.contacts) return null
  const blocks = contactBlocks(take.contacts, frames)
  const prior = reference?.contacts
    ? contactBlocks(reference.contacts, reference.frames)
    : []
  const lanes = order.filter((k) => blocks.some((v) => v.lane === k))
  const ticks = Array.from({ length: Math.ceil(frames / FPS) }, (_, i) => i)
  const jump = (block: ContactBlock) => {
    s.pause()
    if (!s.review) pickContact(s, block)
    s.seek(block.onset)
  }
  return (
    <fieldset className="pg-contact-lanes" aria-label={tx('pgAnchors')}>
      <div className="pg-lanes-head">
        <Tool label={tx('pgTrackView')} onClick={curves}>
          <Spline />
        </Tool>
        <span>{tx('pgAnchors')}</span>
      </div>
      <div className="pg-beat-ruler">
        {ticks.map((i) => (
          <code key={i} style={{ left: (i * FPS * 100) / frames + '%' }}>
            {tx('pgSecondsShort', { n: i })}
          </code>
        ))}
        {/* eslint-disable-next-line no-restricted-syntax -- A transparent scrubber fits the time ruler without a text-field wrapper. */}
        <input
          type="range"
          aria-label={tx('pgDragRuler')}
          min={0}
          max={frames - 1}
          step={1}
          value={frame}
          onChange={(e) => {
            s.pause()
            s.seek(e.currentTarget.valueAsNumber)
          }}
        />
      </div>
      <div className="pg-feet-labels">
        {lanes.map((k) => (
          <div key={k} data-effector={k}>
            {k === 'grasp' ? <Hand /> : <Footprints />}
            <span>{tx(namesForContact[k])}</span>
          </div>
        ))}
      </div>
      <div className="pg-contact-roll">
        {ticks.map((i) => (
          <i key={i} style={{ left: (i * FPS * 100) / frames + '%' }} />
        ))}
        {selected && (
          <div
            className="pg-contact-window"
            style={span(selected.start, selected.end, frames)}
          />
        )}
        {lanes.map((k) => (
          <div className="pg-stance" data-effector={k} key={k}>
            {blocks
              .filter((v) => v.lane === k)
              .map((block) => {
                const { index, start, end, onset, release } = block
                const name =
                  k === 'grasp'
                    ? tx('pgFindGrip')
                    : tx('pgPlantIndex', {
                        foot: tx(namesForContact[k]),
                        n: index + 1,
                      })
                const gripState = block.gripState
                const range = gripState
                  ? tx(gripState)
                  : k === 'grasp'
                    ? tx('pgTouchAt', { from: onset, to: release })
                    : tx('pgPlantSpan', { from: start, to: end - 1 })
                const text = name + ' · ' + range
                return (
                  <button
                    key={index}
                    type="button"
                    aria-label={text}
                    title={text}
                    style={span(start, end, frames)}
                    aria-current={frame >= onset && frame <= release}
                    data-picked={
                      s.page === 'pgMoves' &&
                      s.anchors.section === 'pgTouches' &&
                      matching(s.anchors.point, block)
                    }
                    onClick={() => jump(block)}
                  >
                    {k === 'grasp' && !gripState ? (
                      <span
                        style={span(
                          onset - start,
                          release + 1 - start,
                          end - start,
                        )}
                      />
                    ) : (
                      <code>{gripState ? range : start + '–' + (end - 1)}</code>
                    )}
                  </button>
                )
              })}
            {prior
              .filter((v) => v.lane === k)
              .map((v) => (
                <i
                  key={v.index}
                  className="pg-contact-old"
                  title={tx('pgMarkShift')}
                  style={span(v.onset, v.release + 1, reference!.frames)}
                />
              ))}
          </div>
        ))}
        <div
          className="pg-contact-playhead"
          style={{ left: ((frame + 0.5) * 100) / frames + '%' }}
        />
      </div>
    </fieldset>
  )
}
