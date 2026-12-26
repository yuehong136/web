import { useCallback } from 'react'
import { useStore } from 'zustand'
import type { SearchSession } from './search-session'

/** Which rounds are open and which documents each is narrowed to. */
export function useRoundChoices(
  { state }: SearchSession,
  turnIds: readonly string[],
) {
  const expanded = useStore(state, (current) => current.expanded)
  const filters = useStore(state, (current) => current.filters)
  const latest = turnIds.at(-1)
  // As the list does: without a choice only the latest is open.
  const open = turnIds.filter((id) => expanded[id] ?? id === latest).length

  const toggle = useCallback(
    (turnId: string) =>
      state.setState((current) => ({
        expanded: {
          ...current.expanded,
          [turnId]: !(current.expanded[turnId] ?? turnId === latest),
        },
      })),
    [latest, state],
  )
  const setAll = useCallback(
    (value: boolean) =>
      state.setState({
        expanded: Object.fromEntries(turnIds.map((id) => [id, value])),
      }),
    [state, turnIds],
  )
  const setFilter = useCallback(
    (turnId: string, docIds: string[] | null) =>
      state.setState((current) => ({
        filters: { ...current.filters, [turnId]: docIds },
      })),
    [state],
  )

  return {
    expanded,
    filters,
    allExpanded: open === turnIds.length,
    allCollapsed: open === 0,
    toggle,
    setAll,
    setFilter,
  }
}
