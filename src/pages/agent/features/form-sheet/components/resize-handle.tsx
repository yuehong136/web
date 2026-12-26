import { useEffect, useRef, type KeyboardEvent, type PointerEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { rememberFormWidth } from '../../../canvas/view-preferences'
import { FORM_MIN } from '../../../components/editor-columns/resolve-columns'

const STEP = 16

function show(column: HTMLElement | null, width: number, resizing: boolean) {
  column?.toggleAttribute('data-resizing', resizing)
  column?.style.setProperty('--form', `${width}px`)
}

/**
 * Makes the form column wider or narrower, by dragging or with the arrow keys;
 * a double click brings the usual width back. While it is dragged the width
 * goes straight to the style: neither the form nor the canvas renders.
 */
export function ResizeHandle({ width, max }: { width: number; max: number }) {
  const { t } = useTranslation()
  const drag = useRef<{
    column: HTMLElement | null
    x: number
    from: number
    width: number
  } | null>(null)
  const within = (value: number) =>
    Math.round(Math.max(FORM_MIN, Math.min(value, max)))

  const finish = ({ type }: PointerEvent) => {
    if (!drag.current) return
    const { column, from, width: dragged } = drag.current
    drag.current = null
    const next = type === 'pointerup' ? dragged : from
    show(column, next, false)
    if (next !== from) rememberFormWidth(next)
  }
  // The column outlives a form that is closed with Escape while it is dragged.
  useEffect(
    () => () => {
      if (drag.current) show(drag.current.column, drag.current.from, false)
    },
    [],
  )

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={t('agent.canvas.panel.resize')}
      aria-valuenow={width}
      aria-valuemin={FORM_MIN}
      aria-valuemax={max}
      tabIndex={0}
      className="node-form-handle"
      onPointerDown={(event) => {
        if (event.button !== 0) return
        event.currentTarget.setPointerCapture(event.pointerId)
        const column = event.currentTarget.closest<HTMLElement>(
          '.editor-columns-side',
        )
        drag.current = { column, x: event.clientX + width, from: width, width }
        show(column, width, true)
      }}
      onPointerMove={(event) => {
        if (!drag.current) return
        drag.current.width = within(drag.current.x - event.clientX)
        show(drag.current.column, drag.current.width, true)
      }}
      onPointerUp={finish}
      onPointerCancel={finish}
      onDoubleClick={() => rememberFormWidth(undefined)}
      onKeyDown={(event: KeyboardEvent) => {
        const next = {
          ArrowLeft: width + STEP,
          ArrowRight: width - STEP,
          Home: FORM_MIN,
          End: max,
        }[event.key]
        if (next === undefined) return
        event.preventDefault()
        rememberFormWidth(within(next))
      }}
    />
  )
}
