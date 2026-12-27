import {
  useEffect,
  useEffectEvent,
  useRef,
  type MouseEvent,
  type ReactNode,
} from 'react'
import { useTranslation } from 'react-i18next'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { useIsPhone } from '@/hooks/use-media-query'
import { cn } from '@/lib/utils'
import { RecordList, RecordRow, type RecordContent } from './record-list'

export interface DataTableColumn<T> {
  key: string
  header: ReactNode
  cell: (row: T, index: number) => ReactNode
  /** CSS width for fixed columns, e.g. '7rem'. The flexible column omits it. */
  width?: string
  align?: 'start' | 'center' | 'end'
  /** Hide the column below this breakpoint to keep narrow screens readable. */
  hideBelow?: 'sm' | 'md' | 'lg' | 'xl'
  className?: string
}

export interface DataTableSelection<T> {
  selectedIds: readonly string[]
  /** Receives the full next selection, including ids kept from other pages. */
  onSelectedIdsChange: (ids: string[]) => void
  /** Checkbox label for a row, e.g. "Select report.pdf". */
  rowLabel: (row: T) => string
  /** Header checkbox label; defaults to "Select all rows on this page". */
  allLabel?: string
  /**
   * Work on many rows at once: Shift+click (or Shift+Space) gives every row
   * since the last one the same state, and Escape clears the selection.
   */
  range?: boolean
}

export interface DataTableProps<T> {
  /** Accessible table name. */
  label: string
  columns: DataTableColumn<T>[]
  rows: readonly T[]
  getRowId: (row: T) => string
  selection?: DataTableSelection<T>
  /** Trailing per-row controls (icon buttons, an ActionMenu). */
  rowActions?: (row: T) => ReactNode
  /**
   * Pointer shortcut for opening a row (e.g. into the Inspector). Keyboard
   * users need the same action on a control inside a cell.
   */
  onRowClick?: (row: T) => void
  /** The row shown in an open Inspector. */
  activeRowId?: string
  /**
   * Phones: each row as a list item, name and status first. For tables whose
   * columns would otherwise be hidden or cut off there.
   */
  record?: (row: T) => RecordContent
  /** Shown in place of the body when there are no rows. */
  emptyState?: ReactNode
  density?: 'default' | 'compact'
  /** Keep the header visible while the body scrolls (default true). */
  stickyHeader?: boolean
  className?: string
}

const HIDE = {
  sm: 'hidden sm:table-cell',
  md: 'hidden md:table-cell',
  lg: 'hidden lg:table-cell',
  xl: 'hidden xl:table-cell',
}
const ALIGN = { start: 'text-left', center: 'text-center', end: 'text-right' }
const INTERACTIVE =
  'a, button, input, select, textarea, label, [role="checkbox"], [role="menuitem"], [contenteditable="true"]'

const EDITABLE =
  'input:not([type="checkbox"]), textarea, select, [contenteditable="true"]'
const POPUP = '[role="dialog"], [role="menu"], [role="listbox"]'
/** Own Escape wherever the focus is: a removed button leaves it on the body. */
const MODAL = 'dialog[open], [role="alertdialog"]'

/** Escape anywhere on the page, unless something nearer has a use for it. */
function useEscape(active: boolean, onEscape: () => void) {
  const escape = useEffectEvent(onEscape)
  useEffect(() => {
    if (!active) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing)
        return
      const target = event.target
      if (
        document.querySelector(MODAL) ||
        (target instanceof Element && target.closest(`${EDITABLE}, ${POPUP}`))
      )
        return
      event.preventDefault()
      escape()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [active])
}

/**
 * Column-configured table on ui/table with page-scoped selection, row actions
 * and an empty state. Rows are 44px (36px compact); numbers are tabular.
 */
export function DataTable<T>({
  label,
  columns,
  rows,
  getRowId,
  selection,
  rowActions,
  onRowClick,
  activeRowId,
  record,
  emptyState,
  density = 'default',
  stickyHeader = true,
  className,
}: DataTableProps<T>) {
  const { t } = useTranslation()
  const phone = useIsPhone()
  const ids = rows.map(getRowId)
  const selected = new Set(selection?.selectedIds ?? [])
  const selectedOnPage = ids.filter((id) => selected.has(id)).length
  const allSelected = ids.length > 0 && selectedOnPage === ids.length
  const span = columns.length + (selection ? 1 : 0) + (rowActions ? 1 : 0)
  const cellPadding =
    density === 'compact'
      ? 'px-space-base py-space-xs'
      : 'px-space-base py-space-sm'

  const toggleAll = () => {
    if (!selection) return
    const visible = new Set(ids)
    selection.onSelectedIdsChange(
      allSelected
        ? selection.selectedIds.filter((id) => !visible.has(id))
        : [...new Set([...selection.selectedIds, ...ids])],
    )
  }
  // The row a Shift range starts from, and whether Shift was held.
  const anchor = useRef<string>(undefined)
  const extend = useRef(false)
  const toggle = (id: string, checked: boolean) => {
    if (!selection) return
    const to = ids.indexOf(id)
    const from =
      selection.range && extend.current && anchor.current !== undefined
        ? ids.indexOf(anchor.current)
        : -1
    const changed = new Set(
      from < 0 ? [id] : ids.slice(Math.min(from, to), Math.max(from, to) + 1),
    )
    anchor.current = id
    selection.onSelectedIdsChange(
      checked
        ? [...new Set([...selection.selectedIds, ...changed])]
        : selection.selectedIds.filter((item) => !changed.has(item)),
    )
  }
  useEscape(
    Boolean(selection?.range && selection.selectedIds.length > 0),
    () => {
      anchor.current = undefined
      selection?.onSelectedIdsChange([])
    },
  )
  const rowClick = (row: T) => (event: MouseEvent<HTMLTableRowElement>) => {
    if ((event.target as HTMLElement).closest(INTERACTIVE)) return
    onRowClick?.(row)
  }

  const checkbox = (row: T, id: string) =>
    selection ? (
      <Checkbox
        aria-label={selection.rowLabel(row)}
        checked={selected.has(id)}
        onCheckedChange={(value) => toggle(id, value === true)}
        onClick={(event) => {
          extend.current = event.shiftKey
        }}
        onMouseDown={(event) => {
          if (!selection.range || !event.shiftKey) return
          // Shift+click would also select the text in between.
          event.preventDefault()
          event.currentTarget.focus()
        }}
      />
    ) : null
  const selectAllLabel =
    selection?.allLabel ?? t('common.patterns.table.selectAll')
  const someSelected = selectedOnPage > 0 && !allSelected

  if (record && phone && rows.length > 0)
    return (
      <RecordList
        label={label}
        className={className}
        selectAll={
          selection && {
            label: selectAllLabel,
            checked: allSelected,
            indeterminate: someSelected,
            onToggle: toggleAll,
          }
        }
      >
        {rows.map((row, index) => (
          <RecordRow
            key={ids[index]}
            {...record(row)}
            active={activeRowId === ids[index]}
            selected={selected.has(ids[index])}
            onOpen={onRowClick && (() => onRowClick(row))}
            checkbox={checkbox(row, ids[index])}
            actions={rowActions?.(row)}
          />
        ))}
      </RecordList>
    )

  return (
    <Table
      aria-label={label}
      data-slot="data-table"
      wrapperClassName={cn('min-w-0', className)}
    >
      <TableHeader
        className={cn(stickyHeader && 'sticky top-0 z-10 bg-surface')}
      >
        <TableRow className="hover:bg-transparent">
          {selection ? (
            <TableHead className="h-auto w-10 py-space-xs pr-0 pl-space-md">
              <Checkbox
                aria-label={selectAllLabel}
                checked={allSelected}
                indeterminate={someSelected}
                disabled={!ids.length}
                onCheckedChange={toggleAll}
              />
            </TableHead>
          ) : null}
          {columns.map((column, index) => (
            <TableHead
              key={column.key}
              style={column.width ? { width: column.width } : undefined}
              className={cn(
                'h-auto px-space-base py-space-xs whitespace-nowrap',
                index === 0 && !selection && 'pl-space-md',
                ALIGN[column.align ?? 'start'],
                column.hideBelow && HIDE[column.hideBelow],
              )}
            >
              {column.header}
            </TableHead>
          ))}
          {rowActions ? (
            <TableHead className="h-auto w-px px-space-sm py-space-xs">
              <span className="sr-only">
                {t('common.patterns.table.actions')}
              </span>
            </TableHead>
          ) : null}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.length === 0 ? (
          <TableRow className="hover:bg-transparent">
            <TableCell colSpan={span} className="p-0">
              {emptyState ?? (
                <p className="px-space-md py-space-lg text-center text-sm text-fg-subtle">
                  {t('common.noData')}
                </p>
              )}
            </TableCell>
          </TableRow>
        ) : (
          rows.map((row, index) => {
            const id = ids[index]
            const isSelected = selected.has(id)
            const isActive = activeRowId === id
            return (
              <TableRow
                key={id}
                data-state={isSelected ? 'selected' : undefined}
                aria-current={isActive || undefined}
                onClick={onRowClick ? rowClick(row) : undefined}
                className={cn(
                  'group/row',
                  isActive && 'bg-accent-soft',
                  onRowClick && 'cursor-pointer',
                )}
              >
                {selection ? (
                  <TableCell
                    className={cn(cellPadding, 'w-10 pr-0 pl-space-md')}
                  >
                    {checkbox(row, id)}
                  </TableCell>
                ) : null}
                {columns.map((column, columnIndex) => (
                  <TableCell
                    key={column.key}
                    className={cn(
                      cellPadding,
                      'h-[calc(var(--control-height-sm)+2*var(--space-sm))] text-fg-muted tabular-nums',
                      density === 'compact' &&
                        'h-[calc(var(--control-height-sm)+2*var(--space-xs))]',
                      columnIndex === 0 && !selection && 'pl-space-md',
                      ALIGN[column.align ?? 'start'],
                      column.hideBelow && HIDE[column.hideBelow],
                      column.className,
                    )}
                  >
                    {column.cell(row, index)}
                  </TableCell>
                ))}
                {rowActions ? (
                  <TableCell className={cn(cellPadding, 'w-px px-space-sm')}>
                    <div className="flex items-center justify-end gap-space-2xs whitespace-nowrap">
                      {rowActions(row)}
                    </div>
                  </TableCell>
                ) : null}
              </TableRow>
            )
          })
        )}
      </TableBody>
    </Table>
  )
}
