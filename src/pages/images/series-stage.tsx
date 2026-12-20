import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Grid2x2,
  LoaderCircle,
  Maximize2,
  Scan,
  TriangleAlert,
  XCircle,
} from 'lucide-react'
import {
  seriesFormats,
  seriesSizes,
  type SeriesFormat,
  type SeriesRow,
} from '@/api/image-series'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { LayoutMoveTarget, layoutIssue } from '@/pages/images/layout-canvas'
import {
  SeriesIcon,
  SeriesSelect,
  useFieldName,
} from '@/pages/images/series-controls'
import { layoutKey, sk } from '@/pages/images/series-sheet'
import { useNearArtwork } from '@/pages/images/use-near-artwork'
import type { SeriesStudio } from '@/pages/images/use-series-studio'
import { WorkError } from '@/pages/images/work-feedback'

type Props = { s: SeriesStudio }
type CellProps = Props & { item: SeriesRow; format: SeriesFormat }
export function issueKey(value: string) {
  return value === 'field_required' ? sk + 'blank' : layoutIssue(value)
}
function CellState({ s, item, format }: CellProps) {
  const { t } = useTranslation()
  const board = s.boardFor(item.id, format)
  const row = s.current?.items.find(
    (r) => r.id === item.id && r.selected.includes(format),
  )
  const output = row?.outputs.find((o) => o.id === format)
  const proof = s.proofs.get(item.id)
  if (row?.state === 'failed' || proof?.isError)
    return (
      <span data-tone="danger">
        <XCircle />
        {t(sk + 'state.failed')}
      </span>
    )
  if (output)
    return (
      <span data-tone={output.available ? 'success' : 'muted'}>
        <CheckCheck />
        {output.available ? 'V' + output.number : t(sk + 'gone')}
      </span>
    )
  if (row || proof?.isFetching)
    return (
      <span>
        <LoaderCircle className="animate-spin motion-reduce:animate-none" />
        {t(sk + (row ? 'state.running' : 'checking'))}
      </span>
    )
  if (!board || !s.unchanged(item)) return <span>{t(sk + 'unchecked')}</span>
  if (board.error)
    return (
      <span data-tone="danger" title={t(issueKey(board.error))}>
        <XCircle />
        {t(sk + 'blocked')}
      </span>
    )
  if (board.warnings.length)
    return (
      <span
        data-tone="warning"
        title={board.warnings.map((w) => t(issueKey(w))).join(' · ')}
      >
        <TriangleAlert />
        {t(sk + 'warning')}
      </span>
    )
  return (
    <span data-tone="success">
      <Check />
      {t(sk + 'pass')}
    </span>
  )
}
function Include({ s, item, format }: CellProps) {
  const { t } = useTranslation()
  return (
    <Checkbox
      disabled={s.locked}
      aria-label={t(sk + 'include', {
        name: item.alias,
        format: t(layoutKey + 'board.' + format),
      })}
      checked={item.selected.includes(format)}
      onCheckedChange={() => s.toggle(item, format)}
    />
  )
}
function Cell({ s, item, format }: CellProps) {
  const { t } = useTranslation()
  const board = s.boardFor(item.id, format)
  const active = s.row.id === item.id && s.format === format
  const formatName = t(layoutKey + 'board.' + format)
  const name = item.alias + ' · ' + formatName
  const problem = !!board?.error
  const ready = s.unchanged(item) && !s.proofs.get(item.id)?.isError
  return (
    <div
      className="series-cell"
      data-active={active}
      data-checked={item.selected.includes(format)}
    >
      <div className="series-cell-bar">
        <Include s={s} item={item} format={format} />
        <span className="truncate">{formatName}</span>
        <CellState s={s} item={item} format={format} />
      </div>
      <button
        type="button"
        className="series-thumb focus-ring"
        aria-label={name}
        aria-pressed={active}
        onClick={() => {
          if (problem && ready) s.locate({ row: item, format, board }, true)
          else s.selectCell(item, format)
        }}
        onDoubleClick={() => {
          if (!problem) s.zoom(true)
        }}
      >
        {board?.png && ready ? (
          <img
            draggable={false}
            src={'data:image/png;base64,' + board.png}
            alt=""
          />
        ) : board?.error && ready ? (
          <span className="series-missing">
            <TriangleAlert />
            {t(issueKey(board.error))}
          </span>
        ) : (
          <span
            className="series-ghost"
            style={{ aspectRatio: seriesSizes[format].join('/') }}
          />
        )}
      </button>
      {active && (
        <span className="series-expand">
          <SeriesIcon label={t(sk + 'focus')} action={() => s.zoom(true)}>
            <Maximize2 />
          </SeriesIcon>
        </span>
      )}
    </div>
  )
}
function Strip({ s, item, index }: Props & { item: SeriesRow; index: number }) {
  const { t } = useTranslation()
  const { root, visible } = useNearArtwork<HTMLElement>()
  const { seen } = s
  useEffect(() => {
    if (visible) seen(item.id)
  }, [item.id, visible, seen])
  const current = s.row.id === item.id
  useEffect(() => {
    if (current && root.current) {
      const container = root.current.parentElement
      if (!container || container.scrollHeight <= container.clientHeight) return
      root.current.scrollIntoView({ block: 'nearest' })
    }
  }, [current, index, root])
  const proof = s.proofs.get(item.id)
  return (
    <section ref={root} className="series-strip" aria-label={item.alias}>
      <div className="series-strip-title">
        <button
          type="button"
          className="focus-ring"
          onClick={() => s.selectCell(item, s.format)}
        >
          <span>{String(index + 1).padStart(2, '0')}</span>
          <strong className="truncate">{item.alias}</strong>
        </button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={s.locked}
          onClick={() =>
            s.doc.update({
              ...item,
              selected: item.selected.length === 3 ? [] : [...seriesFormats],
            })
          }
        >
          {t(sk + (item.selected.length === 3 ? 'uncheckRow' : 'checkRow'))}
        </Button>
      </div>
      {proof?.isError && (
        <WorkError error={proof.error} retry={() => void proof.refetch()} />
      )}
      <div className="series-row">
        {seriesFormats.map((format) => (
          <Cell key={format} item={item} format={format} s={s} />
        ))}
      </div>
    </section>
  )
}
function Focus({ s }: Props) {
  const { t } = useTranslation()
  const { row, format, board, target, locked } = s
  const name = useFieldName(s.saved.fields)
  const [width, height] = seriesSizes[format]
  const movable =
    s.saved.fields.some((f) => f.id === target && f.movable) ||
    s.saved.objects.some((o) => o.id === target)
  const rect = board?.positions.find((p) => p.layer_id === target)
  const manual =
    row.overrides[format]?.positions[target] ?? row.positions[target]
  const proof = s.proofs.get(row.id)
  const issue = board?.error
  const disabled = locked || !s.unchanged(row) || proof?.isError
  return (
    <div className="series-focus">
      <SegmentedControl
        fullWidth
        size="sm"
        value={format}
        aria-label={t(layoutKey + 'boards')}
        options={seriesFormats.map((value) => ({
          value,
          label: t(layoutKey + 'board.' + value),
        }))}
        onValueChange={(v) => s.selectCell(row, v)}
      />
      <div className="series-viewport">
        {proof?.isError ? (
          <WorkError error={proof.error} retry={() => void proof.refetch()} />
        ) : board?.png && s.unchanged(row) ? (
          <div
            className="layout-art drawing-transparency"
            style={{
              aspectRatio: width + '/' + height,
              width: 'min(100cqw, ' + (100 * width) / height + 'cqh)',
            }}
          >
            <img
              draggable={false}
              alt={row.alias + ' · ' + t(layoutKey + 'board.' + format)}
              src={'data:image/png;base64,' + board.png}
            />
            {!disabled &&
              board.positions.map((p) => {
                const field = s.saved.fields.find((f) => f.id === p.layer_id)
                if (!field || (p.layer_id === target && movable)) return null
                return (
                  <button
                    type="button"
                    className="layout-target template-target focus-ring"
                    key={p.layer_id}
                    aria-label={t(sk + 'editField', { name: name(field) })}
                    style={{
                      left: p.x * 100 + '%',
                      top: p.y * 100 + '%',
                      width: p.width * 100 + '%',
                      height: p.height * 100 + '%',
                    }}
                    onClick={() => {
                      s.select(p.layer_id)
                      s.edit(field)
                    }}
                  />
                )
              })}
            {movable && rect && !disabled && (
              <LayoutMoveTarget
                key={row.id + format + target}
                rect={rect}
                manual={manual}
                format={format}
                commit={(p) => s.position(p)}
                edit={() => s.edit(s.saved.fields.find((f) => f.id === target))}
              />
            )}
          </div>
        ) : issue && s.unchanged(row) ? (
          <p className="series-missing">{t(issueKey(issue))}</p>
        ) : (
          <output>{t(layoutKey + 'preparing')}</output>
        )}
      </div>
      <div className="series-cell-bar">
        <Include s={s} item={row} format={format} />
        <span>{width + ' × ' + height + ' px'}</span>
        <CellState s={s} item={row} format={format} />
      </div>
      {issue && s.unchanged(row) && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={locked}
          onClick={() => s.locate({ row, format, board }, true)}
        >
          <TriangleAlert />
          {t(sk + 'locate')}
        </Button>
      )}
    </div>
  )
}

export function SeriesStage({ s }: Props) {
  const { t } = useTranslation()
  const { index, rows } = s
  return (
    <section className="series-stage" aria-label={t(layoutKey + 'boards')}>
      <div className="series-nav">
        <SegmentedControl
          size="sm"
          aria-label={t(sk + 'view')}
          value={s.focus ? 'focus' : 'grid'}
          onValueChange={(v) => s.zoom(v === 'focus')}
          options={[
            { value: 'grid', label: t(sk + 'grid'), icon: <Grid2x2 /> },
            { value: 'focus', label: t(sk + 'focus'), icon: <Scan /> },
          ]}
        />
        <div className="series-nav-rows">
          <SeriesIcon
            label={t(sk + 'prevRow')}
            action={() => s.selectCell(rows[index - 1], s.format)}
            disabled={!index}
          >
            <ChevronLeft />
          </SeriesIcon>
          <SeriesSelect
            value={s.row.id}
            title={t(sk + 'goRow')}
            choose={(v) =>
              s.selectCell(rows.find((r) => r.id === v) ?? s.row, s.format)
            }
            options={rows.map((r, i) => ({
              value: r.id,
              label: i + 1 + ' / ' + rows.length + ' · ' + r.alias,
            }))}
          />
          <SeriesIcon
            label={t(sk + 'nextRow')}
            action={() => s.selectCell(rows[index + 1], s.format)}
            disabled={index === rows.length - 1}
          >
            <ChevronRight />
          </SeriesIcon>
        </div>
      </div>
      {s.focus ? (
        <Focus s={s} />
      ) : (
        <div className="series-grid">
          {rows.map((item, i) => (
            <Strip key={item.id} item={item} s={s} index={i} />
          ))}
        </div>
      )}
    </section>
  )
}
