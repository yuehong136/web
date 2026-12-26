import isEqual from 'lodash/isEqual'
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from 'react'
import { useViewPreferences } from '../../canvas/view-preferences'
import type { FormOpening } from '../../hooks/use-show-drawer'
import {
  resolveColumns,
  type Columns,
  type OpenPanels,
  type Room,
} from './resolve-columns'

export type EditorColumnsState = ReturnType<typeof useEditorColumns>

const UNMEASURED = resolveColumns(
  { total: 0, gutter: 0, viewport: 0 },
  { form: false, run: false, rail: false },
)

function measure(row: RefObject<HTMLElement | null>): Room {
  const { width, right } = row.current?.getBoundingClientRect() ?? new DOMRect()
  const viewport = document.documentElement.clientWidth
  return { total: width, gutter: Math.max(0, viewport - right), viewport }
}

/** Where the row begins. The sheets of the editor are drawn over the whole page
 * and start there, below the header, which wraps when it gets narrow. */
const TOP = '--editor-top'

/** Follows the room there is for the panels of the editor. Renders only when a
 * column changes, not with every pixel the window does. */
export function useEditorColumns({
  form: opening,
  run,
  rail,
}: Omit<OpenPanels, 'form'> & { form?: FormOpening }) {
  const row = useRef<HTMLDivElement>(null)
  const wanted = useViewPreferences((state) => state.formWidth)
  const [columns, setColumns] = useState<Columns>()
  /** Where a docked form is drawn. */
  const [slot, setSlot] = useState<HTMLElement | null>(null)

  // Without room for both, the run panel takes the place of the form it finds
  // open, which is back as soon as there is. A form opened later lies on top.
  const [wasRun, setWasRun] = useState(run)
  const [found, setFound] = useState<FormOpening>()
  if (run !== wasRun) {
    setWasRun(run)
    setFound(run ? opening : undefined)
  }
  const { stacked, docks } = columns ?? UNMEASURED
  const waits = !!opening && opening === found && !docks && !stacked
  const form = !!opening && !waits

  const arrange = useEffectEvent(() => {
    const top = row.current?.getBoundingClientRect().top ?? 0
    document.documentElement.style.setProperty(TOP, `${top}px`)
    const next = resolveColumns(measure(row), { form, run, rail }, wanted)
    setColumns((known) => (isEqual(known, next) ? known : next))
  })
  useLayoutEffect(() => arrange(), [form, run, rail, wanted])
  useEffect(() => {
    const element = row.current
    if (!element) return
    const observer = new ResizeObserver(() => {
      arrange()
      element.dataset.settled = ''
    })
    observer.observe(element)
    return () => {
      observer.disconnect()
      document.documentElement.style.removeProperty(TOP)
    }
  }, [])

  /** The size of the canvas once the panels have come to rest, or would have
   * after `change`: they move while the canvas travels to a node. */
  const canvasSize = useCallback(
    (change?: Partial<OpenPanels>) => {
      const room = measure(row)
      const { side } = resolveColumns(
        room,
        { form, run, rail, ...change },
        wanted,
      )
      const height = row.current?.firstElementChild?.clientHeight ?? 0
      return { width: room.total - side, height }
    },
    [form, run, rail, wanted],
  )

  return {
    ...(columns ?? UNMEASURED),
    measured: !!columns,
    row,
    slot,
    setSlot,
    canvasSize,
    formShown: form,
    /** A form that has to wait leaves the way it came. */
    docks: docks || waits,
    /** The form is open in its own column. */
    docked: form && docks,
  }
}
