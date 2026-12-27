import { useEffect, useState } from 'react'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { CollectionView } from '@/components/patterns/view-switch'

/**
 * Collection layout preference shared by the Studio, Agents, Search, Memory
 * and Team lists. Until the user picks a view, small collections open as a
 * card grid and larger ones as rows; an explicit pick is remembered per
 * collection and always wins.
 */

/** Collections at or below this size default to the card grid. */
export const GRID_DEFAULT_MAX_ITEMS = 12

export const COLLECTION_VIEW_KEYS = [
  'studio',
  'agents',
  'search',
  'memory',
  'team-members',
  'team-joined',
] as const
export type CollectionViewKey = (typeof COLLECTION_VIEW_KEYS)[number]

type ChosenViews = Partial<Record<CollectionViewKey, CollectionView>>

interface CollectionViewState {
  /** Views the user picked; a missing key means "not chosen yet". */
  chosen: ChosenViews
  /** The view each collection's size last led to, for the next first load. */
  seen: ChosenViews
  see: (key: CollectionViewKey, view: CollectionView) => void
  choose: (key: CollectionViewKey, view: CollectionView) => void
  reset: () => void
}

const isView = (value: unknown): value is CollectionView =>
  value === 'grid' || value === 'list'

/** Keeps only known keys with valid views from storage. */
export function normalizeChosenViews(value: unknown): ChosenViews {
  if (!value || typeof value !== 'object') return {}
  const record = value as Record<string, unknown>
  const chosen: ChosenViews = {}
  for (const key of COLLECTION_VIEW_KEYS) {
    if (isView(record[key])) chosen[key] = record[key]
  }
  return chosen
}

export const useCollectionViewStore = create<CollectionViewState>()(
  persist(
    (set) => ({
      chosen: {},
      seen: {},
      see: (key, view) =>
        set((state) =>
          state.seen[key] === view
            ? state
            : { seen: { ...state.seen, [key]: view } },
        ),
      choose: (key, view) =>
        set((state) => ({ chosen: { ...state.chosen, [key]: view } })),
      reset: () => set({ chosen: {}, seen: {} }),
    }),
    {
      name: 'collection-view',
      version: 1,
      partialize: ({ chosen, seen }) => ({ chosen, seen }),
      merge: (persisted, current) => {
        const stored = persisted as Partial<
          Record<'chosen' | 'seen', unknown>
        > | null
        return {
          ...current,
          chosen: normalizeChosenViews(stored?.chosen),
          seen: normalizeChosenViews(stored?.seen),
        }
      },
    },
  ),
)

/** The view to show: the user's pick, else grid for small collections. */
export function resolveCollectionView(
  chosen: CollectionView | undefined,
  size: number | undefined,
): CollectionView {
  if (chosen) return chosen
  return size !== undefined && size <= GRID_DEFAULT_MAX_ITEMS ? 'grid' : 'list'
}

/**
 * The collection's view and a setter that records an explicit choice.
 * `size` is the collection's total; while `filtered` is true the size seen
 * before filtering is kept, so typing a search never flips the layout. Until
 * the size is known the view is the one from last time, so a placeholder has
 * the shape of what arrives.
 */
export function useCollectionView(
  key: CollectionViewKey,
  size: number | undefined,
  filtered = false,
): [CollectionView, (view: CollectionView) => void] {
  const chosen = useCollectionViewStore((state) => state.chosen[key])
  const seen = useCollectionViewStore((state) => state.seen[key])
  const { choose, see } = useCollectionViewStore.getState()
  const [baseline, setBaseline] = useState(filtered ? undefined : size)
  if (!filtered && size !== undefined && size !== baseline) setBaseline(size)
  const automatic =
    baseline === undefined
      ? (seen ?? resolveCollectionView(undefined, size))
      : resolveCollectionView(undefined, baseline)
  useEffect(() => {
    if (baseline !== undefined) see(key, automatic)
  }, [automatic, baseline, key, see])
  return [chosen ?? automatic, (view) => choose(key, view)]
}
