import { useState, useRef, useLayoutEffect } from 'react'
import {
  Check,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  Eye,
  Image as ImageIcon,
  Layers2,
  LockKeyhole,
  Minus,
  Pencil,
  Plus,
  Search,
  Type,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { useSession } from './session'
import { Poster, useVisible } from './media'
import { Tool, useText, type Label } from './common'
import { numberTag } from './direction'
import {
  assign,
  durationCode,
  maxTargets,
  restricted,
  roleOf,
  stateLabel,
  type Row,
  type Role,
} from './director-model'
import type { Director } from './use-director'

const labels: Record<Role, Label> = {
  edit: 'daEdit',
  outside: 'daOut',
  reference: 'daRef',
}
export function useRowName() {
  const tx = useText()
  return (r: Row) =>
    tx(r.clip ? 'daShot' : 'daLayer', { index: numberTag(r.number) })
}

function roleChange(d: Director, row: Row, value: Role) {
  if (d.state.id || d.state.review || d.write.isPending) return
  const s = assign(d.scope, row.id, value)
  if (s !== d.scope) d.patch({ scope: s, focus: row.id })
}
export function RolePicker({ d, row }: { d: Director; row: Row }) {
  const tx = useText()
  const role = roleOf(d.scope, row.id)
  const issue = restricted(row, d.scope.image_id)
  const modifying = !d.state.id && !d.state.review
  if (!modifying)
    return role === 'reference' ? (
      <span className="da-readonly">
        <Eye />
        {tx('daRef')}
      </span>
    ) : null
  return (
    <div className="da-role">
      <SegmentedControl<Role>
        size="sm"
        disabled={d.write.isPending}
        value={role}
        aria-label={tx('daLaunch')}
        onValueChange={(value) => roleChange(d, row, value)}
        options={[
          {
            value: 'edit',
            label: tx('daEdit'),
            disabled:
              !!issue ||
              (role !== 'edit' && d.scope.targets.length >= maxTargets),
          },
          {
            value: 'reference',
            label: tx('daRef'),
            disabled:
              role !== 'reference' && d.scope.references.length >= maxTargets,
          },
          { value: 'outside', label: tx('daOut') },
        ]}
      />
      {issue && <small>{tx(issue)}</small>}
    </div>
  )
}

export function Miniature({ row }: { row: Row }) {
  const session = useSession()
  const { ref, visible } = useVisible<HTMLSpanElement>()
  return (
    <span ref={ref} className="da-mini">
      {row.asset ? (
        visible && <Poster space={session} asset={row.asset} />
      ) : row.layer?.kind === 'text' ? (
        <span className="da-title-sample" aria-hidden="true">
          <span>{row.name}</span>
        </span>
      ) : (
        <ImageIcon />
      )}
    </span>
  )
}
function Tile({ d, row, grid }: { d: Director; row: Row; grid: boolean }) {
  const tx = useText()
  const name = useRowName()(row)
  const el = useRef<HTMLDivElement>(null)
  const active = d.focused?.id === row.id
  const role = roleOf(d.scope, row.id)
  const locked = restricted(row, d.scope.image_id)
  const canChange = !d.state.id && !d.state.review
  const step = d.mission?.steps.find((s) => s.target_id === row.id)
  const used = !!step && d.picks.some((p) => p.shoot_id === step.shoot_id)
  const changed = d.steps.some((s) => s.target_id === row.id)
  const Icon = row.locked
    ? LockKeyhole
    : role === 'reference'
      ? Eye
      : role === 'edit'
        ? Check
        : Plus
  const nextRole =
    role === 'outside' ? (locked ? 'reference' : 'edit') : 'outside'
  const disabled =
    nextRole === 'edit'
      ? d.scope.targets.length >= maxTargets
      : nextRole === 'reference' && d.scope.references.length >= maxTargets
  const status = step
    ? stateLabel(step.state)
    : role === 'edit' && !canChange && !changed && d.mission?.proposal
      ? 'daKeep'
      : labels[role]
  useLayoutEffect(() => {
    if (active && !grid)
      el.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [active, grid])
  return (
    <div
      ref={el}
      className="da-tile"
      data-active={active}
      data-role={role}
      data-used={used}
      data-kept={status === 'daKeep'}
    >
      <button
        type="button"
        aria-pressed={active}
        aria-label={name + ' · ' + row.name + ' · ' + tx(status)}
        title={row.name}
        className="da-picture-select"
        onClick={() => d.patch({ focus: row.id, grid: false })}
      >
        <Miniature row={row} />
        <span className="da-image-label">
          {row.layer ? (
            <>
              {row.layer.kind === 'text' ? <Type /> : <Layers2 />}
              {numberTag(row.number)}
            </>
          ) : (
            numberTag(row.number)
          )}
        </span>
        {row.clip && (
          <span className="da-image-time">
            {tx('seconds', { n: durationCode(row.length) })}
          </span>
        )}
        <span className="da-tile-title">{row.name || name}</span>
      </button>
      {canChange ? (
        <button
          type="button"
          className="da-role-mark"
          aria-label={name + ' · ' + tx(labels[nextRole])}
          title={disabled ? tx('daLimit') : tx(labels[nextRole])}
          disabled={disabled || d.write.isPending}
          onClick={() => roleChange(d, row, nextRole)}
        >
          <Icon />
        </button>
      ) : (
        <span className="da-role-mark" title={tx(status)}>
          {used ? (
            <CircleCheck />
          ) : role === 'reference' ? (
            <Eye />
          ) : step ? (
            <span data-progress={step.state} />
          ) : status === 'daKeep' ? (
            <Minus />
          ) : changed ? (
            <Pencil />
          ) : (
            <Check />
          )}
        </span>
      )}
    </div>
  )
}
export function Strip({ d, grid = false }: { d: Director; grid?: boolean }) {
  const tx = useText()
  const [query, search] = useState('')
  const [current, setPage] = useState(0)
  const [only, included] = useState(false)
  const focused = d.focused?.id
  const name = useRowName()
  const filter = query.trim().toLocaleLowerCase()
  const rows = grid
    ? d.shown.filter(
        (r) =>
          (!only || roleOf(d.scope, r.id) !== 'outside') &&
          (!filter ||
            (r.name + ' ' + name(r)).toLocaleLowerCase().includes(filter)),
      )
    : d.shown
  const perPage = grid ? 36 : 24
  const pages = Math.max(1, Math.ceil(rows.length / perPage))
  const page = grid
    ? Math.min(pages - 1, current)
    : Math.max(0, Math.floor(rows.findIndex((r) => r.id === focused) / perPage))
  const visible = rows.slice(page * perPage, (page + 1) * perPage)
  const edit = !d.state.id && !d.state.review
  const change = (n: number) =>
    grid ? setPage(n) : d.patch({ focus: rows[n * perPage]?.id })
  const editable = visible
    .filter((r) => !restricted(r, d.scope.image_id))
    .slice(0, maxTargets)
  function select(targets: string[]) {
    d.changeScope({ targets, references: [] })
    if (targets.length && !targets.includes(focused ?? ''))
      d.patch({ focus: targets[0] })
  }
  return (
    <div className={grid ? 'da-grid' : 'da-rail'}>
      <div className="da-bar">
        {grid ? (
          <div className="da-search">
            <Search />
            <Input
              value={query}
              placeholder={tx('daSearch')}
              aria-label={tx('daSearch')}
              onChange={(e) => {
                search(e.target.value)
                setPage(0)
              }}
            />
          </div>
        ) : (
          <b>
            {tx('daScope', {
              nEdit: d.scope.targets.length,
              nRef: d.scope.references.length,
            })}
          </b>
        )}
        {grid && edit && (
          <Button
            variant="ghost"
            size="sm"
            className="aria-pressed:bg-accent-soft aria-pressed:text-accent-fg"
            aria-pressed={only}
            onClick={() => {
              included(!only)
              setPage(0)
            }}
          >
            {tx(only ? 'daAllRows' : 'daSelected')}
          </Button>
        )}
        {pages > 1 && (
          <div className="da-pager">
            <Tool
              label={tx('daPrev')}
              disabled={!page}
              onClick={() => change(page - 1)}
            >
              <ChevronLeft />
            </Tool>
            <code>
              {page + 1} / {pages}
            </code>
            <Tool
              label={tx('daNext')}
              disabled={page + 1 >= pages}
              onClick={() => change(page + 1)}
            >
              <ChevronRight />
            </Tool>
          </div>
        )}
        {edit && (
          <div className="da-preset">
            {d.focused && !restricted(d.focused, d.scope.image_id) && (
              <Button
                variant="ghost"
                size="sm"
                disabled={d.write.isPending}
                onClick={() => select([d.focused!.id])}
              >
                {tx('daCurrent')}
              </Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              title={tx('daLimit')}
              disabled={d.write.isPending || !editable.length}
              onClick={() => select(editable.map((r) => r.id))}
            >
              {tx('daAll')} · {editable.length}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={d.write.isPending || !d.selected.length}
              onClick={() => select([])}
            >
              {tx('daNone')}
            </Button>
          </div>
        )}
      </div>
      <div className="da-tiles">
        {visible.map((row) => (
          <Tile key={row.id} d={d} row={row} grid={grid} />
        ))}
        {!visible.length && <p>{tx('daNoMatch')}</p>}
      </div>
    </div>
  )
}
