import { useState } from 'react'
import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'
import { Clapperboard, Route } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { useDesk } from './session'
import { Problem, useText } from './common'
import type { Director } from './use-director'
import { SequenceBrief, useAtlas } from './sequence-scope'
import { clear, pageOf, SequenceFilm, type Browse } from './sequence-film'
import { ContinuityPanel } from './sequence-continuity'
import './sequence.css'
import './sequence-cards.css'

type Mode = 'plan' | 'look'
type Inspector = { mode: Mode; roleId?: string }
export function SequenceDesk({ d }: { d: Director }) {
  const tx = useText()
  const fail = useDesk((s) => s.failure)
  const { info, map } = useAtlas(d)
  const [ui] = useState(() =>
    createStore<Browse & Inspector>()(() => ({
      ...clear,
      mode: 'plan',
      page: pageOf((d.focused?.number ?? 1) - 1),
    })),
  )
  const view = useStore(ui)
  const { mode, roleId } = view
  const update = ui.setState
  const seat =
    map?.items.find((c) => c.clip.id === d.state.focus) ?? map?.items[0]
  const cast =
    map?.cast.find((c) => c.role.id === roleId) ??
    map?.cast.find((c) => c.uses.has(seat?.index ?? -1)) ??
    map?.cast[0]
  if (!map || !seat)
    return (
      <section className="da-empty">
        {info.isError ? (
          <Problem reason={info.error}>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void info.refetch()}
            >
              {tx('retry')}
            </Button>
          </Problem>
        ) : (
          <output>{tx(info.isPending ? 'loading' : 'sqNoEdit')}</output>
        )}
      </section>
    )
  function jump(at: number) {
    const item = map?.items[at]
    if (!item) return
    d.locate(item.clip.id)
    update({ ...clear, page: pageOf(at) })
  }
  return (
    <div className="da-desk sq-desk">
      <SequenceFilm
        d={d}
        map={map}
        cast={mode === 'look' ? cast : undefined}
        seat={seat}
        jump={jump}
        browse={view}
        set={update}
        examine={(at, roleId) => {
          d.locate(map.items[at].clip.id)
          update({ mode: 'look', roleId })
        }}
      />
      <aside className="da-panel" aria-busy={d.write.isPending}>
        <div className="sq-tabs">
          <SegmentedControl<Mode>
            disabled={d.write.isPending}
            fullWidth
            value={mode}
            aria-label={tx('sqInspector')}
            onValueChange={(mode) => update({ mode, track: false })}
            options={[
              { value: 'plan', icon: <Clapperboard />, label: tx('sqPlan') },
              {
                value: 'look',
                icon: <Route />,
                label:
                  tx('sqContinuity') + (map.stale ? ' · ' + map.stale : ''),
              },
            ]}
          />
        </div>
        <Problem
          reason={d.write.error ?? fail ?? info.error}
          dismiss={d.dismiss}
        />
        {mode === 'plan' ? (
          <SequenceBrief d={d} map={map} />
        ) : (
          <ContinuityPanel
            d={d}
            map={map}
            cast={cast}
            seat={seat}
            select={(roleId) => update({ roleId, track: false })}
            jump={jump}
            track={view.track}
            setTrack={() =>
              update({ ...clear, track: !view.track, roleId: cast?.role.id })
            }
          />
        )}
      </aside>
    </div>
  )
}
