import {
  useLayoutEffect,
  useRef,
  type ReactNode,
  type KeyboardEvent,
} from 'react'
import {
  List,
  useDynamicRowHeight,
  useListCallbackRef,
  type RowComponentProps,
} from 'react-window'

type Contents = {
  render: (index: number) => ReactNode
}
function Row({
  ariaAttributes,
  index,
  style,
  render,
}: RowComponentProps<Contents>) {
  return (
    <div {...ariaAttributes} style={style}>
      {render(index)}
    </div>
  )
}

type Props = {
  className: string
  label: string
  count: number
  active: number
  estimate: number
  reset?: number | string
  rowKey: (i: number) => string
  children: Contents['render']
  onWidth?: (width: number) => void
  navigate?: boolean
}

// The list owns measurement and scroll correction. Active playback is allowed to
// follow a row, but must not steal the cursor from someone browsing other rows.
export function StudioList({
  className,
  label,
  count,
  active,
  estimate,
  reset,
  rowKey,
  children,
  onWidth,
  navigate,
}: Props) {
  const [list, bindList] = useListCallbackRef(null)
  const heights = useDynamicRowHeight({
    defaultRowHeight: estimate,
    key: reset,
  })
  const pending = useRef<number | null>(null)
  useLayoutEffect(() => {
    const current = list
    if (
      !current?.element ||
      active < 0 ||
      active >= count ||
      current.element.contains(document.activeElement)
    )
      return
    current.scrollToRow({ index: active, align: 'auto' })
  }, [active, count, reset, list])
  function focusRow() {
    const index = pending.current
    const viewport = list?.element
    if (index == null || !viewport) return
    if (!viewport.contains(document.activeElement)) {
      pending.current = null
      return
    }
    const button = viewport.querySelector<HTMLButtonElement>(
      '[aria-posinset="' + (index + 1) + '"] button',
    )
    if (button) {
      button.focus({ preventScroll: true })
      pending.current = null
    }
  }
  function keys(e: KeyboardEvent<HTMLDivElement>) {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.shiftKey || e.metaKey)
      return
    const row = (e.target as Element).closest('[aria-posinset]')
    const from =
      pending.current ?? Number(row?.getAttribute('aria-posinset')) - 1
    const index =
      e.key === 'Home'
        ? 0
        : e.key === 'End'
          ? count - 1
          : e.key === 'ArrowDown'
            ? from + 1
            : e.key === 'ArrowUp'
              ? from - 1
              : -1
    if (index < 0 || index >= count) return
    e.preventDefault()
    pending.current = index
    const view = list
    // Hold focus when scrolling unmounts the originating button.
    view?.element?.focus({ preventScroll: true })
    view?.scrollToRow({ index })
    focusRow()
  }
  return (
    <List
      listRef={bindList}
      tabIndex={-1}
      className={className}
      aria-label={label}
      defaultHeight={520}
      overscanCount={3}
      rowCount={count}
      rowHeight={heights}
      rowKey={rowKey}
      rowComponent={Row}
      rowProps={{ render: children }}
      onResize={({ width }) => {
        if (width > 0) onWidth?.(width)
      }}
      onRowsRendered={focusRow}
      onKeyDown={navigate ? keys : undefined}
    />
  )
}
