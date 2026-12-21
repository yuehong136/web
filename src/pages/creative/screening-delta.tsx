import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { ArrowRight, ChevronDown, CopyCheck, LocateFixed } from 'lucide-react'
import { reviews, type Screening } from '@/api/creative-reviews'
import { teamKeys, type Delta, type Scope } from '@/api/creative-team'
import { SelectWithSearch } from '@/components/ui/select-with-search'
import { Button } from '@/components/ui/button'
import { Problem, useText } from './common'
import { timecode } from './timeline'

import { screeningLabel, type ScreenStore } from './screening-model'
import { CutCompare } from './cut-compare'
import styles from './screening-delta.css?inline'
const names = {
  start: 'rvShift',
  frames: 'rvLength',
  picture: 'rvPicture',
  dialogue: 'rvDialogue',
  look: 'rvLook',
  lock: 'rvLock',
  title: 'rvTitleDelta',
  added: 'rvAdd',
  removed: 'rvRemove',
} as const
export function DeltaList({
  delta,
  seek,
}: {
  delta: Delta
  seek?: (frame: number) => void
}) {
  const { board, format, layers, audio, items } = delta
  const tx = useText()
  const [limit, show] = useState(40)
  const count = items.length
  return (
    <div className="rv-deltas">
      <style>{styles}</style>
      {delta.same_media && (
        <p className="rv-row">
          <CopyCheck />
          {tx('rvIdenticalFile')}
        </p>
      )}
      {!count && !board && !format && !audio && <p>{tx('rvDeltaNone')}</p>}
      {format && <p>{tx('rvFormat')}</p>}
      {board && <p>{tx('rvLayers', { n: layers })}</p>}
      {audio && <p>{tx('rvAudio')}</p>}
      {!!count && <small>{tx('rvDifference', { n: count })}</small>}
      {items.slice(0, limit).map((n) => {
        const content = (
          <>
            <strong>{n.title}</strong>
            <small>{n.flags.map((f) => tx(names[f])).join(' · ')}</small>
            <span className="rv-row">
              {n.before !== null && n.before !== n.after && (
                <code>{timecode(n.before)}</code>
              )}
              {n.before !== null &&
                n.after !== null &&
                n.before !== n.after && <ArrowRight />}
              {n.after !== null && <code>{timecode(n.after)}</code>}
              {seek && n.after !== null && <LocateFixed />}
            </span>
            {n.old_frames !== n.frames && !!n.old_frames && !!n.frames && (
              <small>
                {tx('frames', { n: n.old_frames })} →{' '}
                {tx('frames', { n: n.frames })}
              </small>
            )}
          </>
        )
        return seek && n.after !== null ? (
          <button
            type="button"
            key={n.id}
            title={tx('rvSeekDelta')}
            onClick={() => seek(n.after!)}
          >
            {content}
          </button>
        ) : (
          <div key={n.id}>{content}</div>
        )
      })}
      {limit < count && (
        <Button variant="outline" size="sm" onClick={() => show(limit + 40)}>
          <ChevronDown />
          {tx('rvMoreChanges', { n: count - limit })}
        </Button>
      )}
    </div>
  )
}
export function ComparePanel({
  scope,
  screen,
  reference,
  options,
  pick,
  store,
}: {
  scope: Scope
  screen: Screening
  reference: Screening
  options: Screening[]
  pick: (id: string) => void
  store: ScreenStore
}) {
  const tx = useText()
  const delta = useQuery({
    queryKey: teamKeys.compare(scope, screen.id, reference.id),
    queryFn: ({ signal }) =>
      reviews.delta(scope, screen.id, reference.id, signal),
    retry: false,
    staleTime: Infinity,
    gcTime: 0,
  })
  return (
    <div className="rv-pane-body rv-form">
      <div className="rv-field">
        <strong>{tx('rvBaseline')}</strong>
        <SelectWithSearch
          value={reference.id}
          ariaLabel={tx('rvBaseline')}
          onChange={(v) => {
            if (v) pick(v)
          }}
          options={options.map((r) => ({
            value: r.id,
            label: screeningLabel(tx('vLabel', { n: r.number }), r.title),
          }))}
        />
        <small>
          {tx('rvPrimary')} ·{' '}
          {screeningLabel(tx('vLabel', { n: screen.number }), screen.title)}
        </small>
      </div>
      <Problem reason={delta.error} />
      {delta.data ? (
        <>
          <CutCompare
            key={reference.id}
            items={delta.data.items}
            other={reference.frames}
            store={store}
          />
          <DeltaList
            key={'changes-' + reference.id}
            delta={delta.data}
            seek={store.getState().seek}
          />
        </>
      ) : (
        delta.isFetching && <output>{tx('loadingMedia')}</output>
      )}
    </div>
  )
}
