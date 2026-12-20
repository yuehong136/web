import { useCallback, useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import {
  seriesFormats,
  type ImageSeries,
  type SeriesBoard,
  type SeriesFormat,
  type SeriesRow,
} from '@/api/image-series'
import {
  ongoing,
  refreshSeriesWork,
  useProjectAssets,
  useSeriesProofs,
  useSeriesRun,
} from '@/hooks/use-series-request'
import {
  change,
  move,
  newRow,
  positionIssue,
  readyBoard,
  rowContent,
  toggle,
  type SeriesField,
} from '@/pages/images/series-sheet'
import { useSeriesDocument } from '@/pages/images/use-series-document'
import type { Studio } from '@/pages/images/use-version-studio'

export type Panel =
  'import' | 'shelf' | 'review' | 'results' | 'remove' | 'discard' | 'reload'
export type Selection = {
  row: SeriesRow
  format: SeriesFormat
  board?: SeriesBoard
}
export function useSeriesStudio(saved: ImageSeries, studio: Studio) {
  const {
    work,
    support,
    draft: { online },
    leave: { setTextChanged },
  } = studio
  const [active, pick] = useState(saved.sheet.rows[0].id)
  const [format, showFormat] = useState<SeriesFormat>('square')
  const [focus, zoom] = useState(
    () => window.matchMedia?.('(max-width: 760px)').matches ?? false,
  )
  const objectControls = useRef<HTMLElement>(null)
  const bindControls = useCallback((section: HTMLElement | null) => {
    objectControls.current = section
  }, [])
  const [target, select] = useState(saved.fields[0].id)
  const [field, edit] = useState<SeriesField>()
  const last = saved.runs[0]
  const [runId, setRunId] = useState(last?.id)
  const [panel, open] = useState<Panel | undefined>(() =>
    last && ongoing(last.state) ? 'results' : undefined,
  )
  const [visible, track] = useState<Set<string>>(() => new Set())
  const seen = useCallback(
    (id: string) =>
      track((prev) => (prev.has(id) ? prev : new Set([...prev, id]))),
    [],
  )
  const [all, checkAll] = useState(false)
  const client = useQueryClient()
  const delivery = useSeriesRun(saved, runId)
  const { status, mutation, remember, owner } = delivery
  const result = status.data
  const selectedRun = saved.runs.find((r) => r.id === runId)
  const activeRun = result
    ? ongoing(result.state)
    : !!selectedRun && ongoing(selectedRun.state)
  const locked = mutation.isPending || activeRun
  const doc = useSeriesDocument(saved, online, locked)
  const { sheet, synced, dirty, save, update, patch } = doc
  const rows = sheet.rows
  const row = rows.find((r) => r.id === active) ?? rows[0]
  const index = rows.indexOf(row)
  const assets = useProjectAssets(work.id, !!support.project_assets).list
  const ready = synced && !locked
  const { proofs, refresh } = useSeriesProofs(
    saved,
    row.id,
    visible,
    ready,
    all,
  )
  function unchanged(item: SeriesRow) {
    const persisted = saved.sheet.rows.find((r) => r.id === item.id)
    return (
      !!persisted &&
      (item === persisted || rowContent(item) === rowContent(persisted))
    )
  }
  const boardFor = (id: string, f: SeriesFormat) =>
    proofs.get(id)?.data?.boards.find((b) => b.id === f)
  const board = boardFor(row.id, format)
  const checked = (r: SeriesRow) => {
    const q = proofs.get(r.id)
    return !!q?.data && !q.isError && !q.isFetching
  }
  const complete = rows.every(checked)
  const wanted = rows.filter((r) => r.selected.length)
  const selected: Selection[] = wanted.flatMap((r) =>
    r.selected.map((f) => ({ row: r, format: f, board: boardFor(r.id, f) })),
  )
  const blocked = selected.filter((c) => c.board?.error)
  const warnings = selected.filter(
    (c) => c.board?.warnings.length && !c.board.error,
  )
  const canReview = ready && !!selected.length && wanted.every(checked)
  const current =
    synced && saved.revision === result?.revision ? result : undefined

  useEffect(() => {
    setTextChanged(dirty || save.isPending || !!field)
    return () => setTextChanged(false)
  }, [dirty, save.isPending, field, setTextChanged])
  useEffect(() => {
    if (result && result.state !== selectedRun?.state) remember(result)
  }, [result, selectedRun?.state, remember])
  const done =
    result && !ongoing(result.state) ? result.manifest_digest : undefined
  useEffect(() => {
    if (done) refreshSeriesWork(client, owner, work.id)
  }, [done, client, owner, work.id])
  function selectCell(item: SeriesRow, f: SeriesFormat) {
    pick(item.id)
    showFormat(f)
  }
  function locate(cell: Selection) {
    selectCell(cell.row, cell.format)
    open(undefined)
    const id = cell.board?.issue_layer_id
    const targetField = saved.fields.find((f) => f.id === id)
    const object = saved.objects.find((item) => item.id === id)
    if (id && (targetField || object)) select(id)
    if (
      targetField &&
      (!positionIssue(cell.board?.error) || !targetField.movable)
    ) {
      edit(targetField)
      return
    }
    // A failed bounds check can have no preview. Keep the grid available
    // while focusing the control that can correct the offending layer.
    if (cell.board?.png) zoom(true)
    requestAnimationFrame(() => {
      const section = objectControls.current
      if (!section) return
      const slider = section.querySelector<HTMLElement>(
        'input[type="range"], [role="slider"]',
      )
      const control = slider ?? section
      control.focus({ preventScroll: true })
      section.scrollIntoView({ block: 'nearest' })
    })
  }
  function replace(next: SeriesRow[]) {
    patch({ ...sheet, rows: next })
    pick(next[0].id)
    showFormat('square')
    open(undefined)
  }
  function add(duplicate = false) {
    if (rows.length >= 10) return
    const next = newRow(rows.length, rows)
    const inserted = duplicate
      ? { ...row, id: next.id, alias: next.alias }
      : next
    patch({
      ...sheet,
      rows: [...rows.slice(0, index + 1), inserted, ...rows.slice(index + 1)],
    })
    pick(inserted.id)
  }
  function remove() {
    if (rows.length <= 1) return
    patch({ ...sheet, rows: rows.filter((r) => r.id !== row.id) })
    pick((rows[index + 1] ?? rows[index - 1]).id)
    open(undefined)
  }
  function includePassed() {
    if (!ready || !complete) return
    patch({
      ...sheet,
      rows: rows.map((r) => ({
        ...r,
        selected: seriesFormats.filter((f) => readyBoard(boardFor(r.id, f))),
      })),
    })
  }
  function omitBlocked() {
    if (!canReview) return
    patch({
      ...sheet,
      rows: rows.map((r) => ({
        ...r,
        selected: r.selected.filter((f) => !boardFor(r.id, f)?.error),
      })),
    })
    open(undefined)
  }
  function position(
    { x, y, scale }: { x: number; y: number; scale: number },
    group?: string,
  ) {
    update(
      change(row, format, 'positions', target, { x, y, scale }),
      group && row.id + format + target + group,
    )
  }
  function submit(retry?: string) {
    if (!ready) return
    const plans: Record<string, string> = {}
    if (!retry) {
      if (!canReview || blocked.length) return
      for (const r of wanted) {
        const ticket = proofs.get(r.id)?.data?.ticket
        if (!ticket) return
        plans[r.id] = ticket
      }
    }
    if (retry && !current) return
    mutation.mutate(
      retry && current ? { run: current.id, row: retry } : { plans },
      {
        onSuccess: (run) => {
          setRunId(run.id)
          open('results')
        },
      },
    )
  }
  return {
    saved,
    doc,
    online,
    locked,
    ready,
    rows,
    index,
    row,
    format,
    selectCell,
    target,
    bindControls,
    select,
    focus,
    zoom,
    field,
    edit,
    proofs,
    boardFor,
    unchanged,
    board,
    seen,
    refresh,
    locate,
    add,
    remove,
    replace,
    selected,
    blocked,
    warnings,
    complete,
    canReview,
    includePassed,
    omitBlocked,
    checkAll: () => checkAll(true),
    checkingAll: all && !complete,
    position,
    assets,
    withAssets: !!support.project_assets,
    move: (n: number) =>
      patch({ ...sheet, rows: move(rows, index, index + n) }),
    toggle: (item: SeriesRow, f: SeriesFormat) => update(toggle(item, f)),
    panel,
    open,
    delivery,
    runId,
    setRunId,
    current,
    submit,
    activeRun,
  }
}
export type SeriesStudio = ReturnType<typeof useSeriesStudio>
