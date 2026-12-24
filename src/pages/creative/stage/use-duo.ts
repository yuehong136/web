import { useState } from 'react'
import type { Joint, PerformanceTake } from '@/api/creative-performance'
import type { Side } from '@/api/creative-takes'
import type { Pair } from '@/pages/creative/stage/inspection'
import type { Decision } from '@/pages/creative/stage/use-stage'

export type Look = 'base' | 'both' | Side
export type Duo = {
  id: string
  group: string
  revision: string
  basis: PerformanceTake
  takes: Partial<Record<Side, Decision>>
  view: Look
}
export const looks: Partial<Record<string, Look>> = {
  '0': 'base',
  '1': 'A',
  '2': 'B',
  c: 'both',
}
export function visible(duo: Duo, view: Look) {
  const { A, B } = duo.takes
  return view === 'base' || (view === 'both' ? !!(A && B) : !!duo.takes[view])
}

export function startDuo(on: Omit<Duo, 'view'>): Duo {
  const { A, B } = on.takes
  return { ...on, view: A && B ? 'both' : A ? 'A' : 'B' }
}
// Side by side unless the wipe or the joint loupe is asked for.
export function layoutOf(
  duo: Duo,
  mode: boolean | 'detail' | 'wipe' | 'full',
  joint: Joint,
): Pair {
  return {
    clip: duo.id,
    offer: duo.group,
    full: mode !== 'wipe' && mode !== 'detail',
    detail: mode === 'detail' ? { joint, zoom: 1 } : undefined,
  }
}

// Two verified takes over one original. Looking at another one is only a view:
// the clock, the playback and the cut stay as they are.
export function useDuo(id: string, current: PerformanceTake, revision: string) {
  const [state, open] = useState<Duo | null>(null)
  const duo =
    state?.id === id && state.basis === current && state.revision === revision
      ? state
      : null
  const both = duo?.view === 'both'
  const side: Side | null =
    !duo || duo.view === 'base' ? null : both ? 'B' : (duo.view as Side)
  return {
    duo,
    open,
    take: duo ? ((side && duo.takes[side]?.draft) ?? current) : undefined,
    reference: both ? duo.takes.A?.draft : undefined,
  }
}
