import { useEffect, useReducer } from 'react'
import type { ImageSeries, SeriesRow, SeriesSheet } from '@/api/image-series'
import { useSeriesSave } from '@/hooks/use-series-request'
import { history, issue, record } from '@/pages/images/series-sheet'

export function useSeriesDocument(
  saved: ImageSeries,
  online: boolean,
  locked: boolean,
) {
  const [log, dispatch] = useReducer(record, saved.sheet, history)
  const sheet = log.current
  const dirty = sheet !== saved.sheet
  const problem = issue(sheet)
  const save = useSeriesSave(saved)
  const { isPending, isError, mutate, reset } = save
  const ready = online && !locked && !problem && !isPending && !isError
  useEffect(() => {
    if (!dirty || !ready) return
    const timer = window.setTimeout(() => mutate(sheet), 360)
    return () => window.clearTimeout(timer)
  }, [dirty, ready, mutate, sheet])
  function patch(next: SeriesSheet, group?: string) {
    if (locked) return
    dispatch({ sheet: next, group })
  }
  function update(row: SeriesRow, group?: string) {
    patch(
      {
        ...sheet,
        rows: sheet.rows.map((item) => (item.id === row.id ? row : item)),
      },
      group,
    )
  }
  function flush() {
    if (dirty && ready) mutate(sheet)
  }
  return {
    sheet,
    dirty,
    problem,
    patch,
    update,
    flush,
    save,
    synced: !dirty && !isPending && !problem && !isError && online,
    retry: () => {
      if (!isPending) reset()
    },
    undo: log.past.length && !locked ? () => dispatch('undo') : undefined,
    redo: log.future.length && !locked ? () => dispatch('redo') : undefined,
  }
}
export type SeriesDocument = ReturnType<typeof useSeriesDocument>
