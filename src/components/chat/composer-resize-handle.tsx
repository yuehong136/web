import {
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent,
  type Dispatch,
  type SetStateAction,
} from 'react'
import { useTranslation } from 'react-i18next'

const MIN_HEIGHT = 40
const STEP = 16

// Keep the toolbar and part of the thread visible above the soft keyboard.
const maxHeight = () =>
  typeof window === 'undefined'
    ? 400
    : Math.max(
        MIN_HEIGHT,
        Math.min(
          400,
          Math.floor(
            (window.visualViewport?.height ?? window.innerHeight) * 0.45,
          ),
        ),
      )

interface Props {
  height?: number
  onHeight: Dispatch<SetStateAction<number | undefined>>
}

/** Top edge of the composer. Pointer capture keeps the drag local to this draft. */
export function ComposerResizeHandle({ height, onHeight }: Props) {
  const { t } = useTranslation()
  const handle = useRef<HTMLInputElement>(null)
  const drag = useRef<{ id: number; bottom: number; previous?: number } | null>(
    null,
  )
  const [limit, setLimit] = useState(maxHeight)
  const [natural, setNatural] = useState(MIN_HEIGHT)
  const clamp = (value: number) =>
    Math.round(Math.min(limit, Math.max(MIN_HEIGHT, value)))

  useLayoutEffect(() => {
    const viewport = window.visualViewport
    const changed = () => {
      const max = maxHeight()
      setLimit(max)
      onHeight((previous) =>
        previous === undefined ? undefined : Math.min(previous, max),
      )
    }
    window.addEventListener('resize', changed)
    viewport?.addEventListener('resize', changed)
    return () => {
      window.removeEventListener('resize', changed)
      viewport?.removeEventListener('resize', changed)
    }
  }, [onHeight])
  const manual = height !== undefined
  useLayoutEffect(() => {
    const area = handle.current
      ?.closest('form')
      ?.querySelector('textarea.prompt-input-textarea')
    if (!area || manual || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => {
      setNatural(
        Math.round(
          entry.borderBoxSize?.[0]?.blockSize ?? entry.contentRect.height,
        ),
      )
    })
    observer.observe(area)
    return () => observer.disconnect()
  }, [manual])

  const current = clamp(height ?? natural)
  const finish = ({ pointerId, type }: PointerEvent) => {
    const active = drag.current
    if (!active || pointerId !== active.id) return
    drag.current = null
    if (type !== 'pointerup')
      onHeight(
        active.previous === undefined ? undefined : clamp(active.previous),
      )
  }
  return (
    <span className="composer-resize-handle absolute left-1/2 grid h-6 w-16 -translate-x-1/2 touch-none place-items-center rounded-radius-full select-none">
      <input
        ref={handle}
        type="range"
        className="pointer-events-none absolute inset-0 size-full touch-none opacity-0"
        aria-label={t('chat.composer.resize')}
        aria-orientation="vertical"
        min={MIN_HEIGHT}
        max={limit}
        value={current}
        onChange={(event) => onHeight(clamp(event.currentTarget.valueAsNumber))}
        aria-valuetext={manual ? undefined : t('chat.composer.autoHeight')}
        title={t('chat.composer.resizeHint')}
        onKeyDown={(event) => {
          if (
            event.nativeEvent.isComposing ||
            event.defaultPrevented ||
            drag.current
          )
            return
          if (event.key === 'Enter' || event.key === 'Escape') {
            event.preventDefault()
            event.stopPropagation()
            onHeight(undefined)
            return
          }
          const next = {
            ArrowUp: current + STEP,
            ArrowDown: current - STEP,
            Home: MIN_HEIGHT,
            End: limit,
          }[event.key]
          if (next === undefined) return
          event.preventDefault()
          event.stopPropagation()
          onHeight(clamp(next))
        }}
      />
      {/* Pointer movement is relative to the top edge. A native range track
          would jump to an absolute value under the finger on touch release. */}
      <span
        className="absolute inset-0 touch-none"
        aria-hidden="true"
        title={t('chat.composer.resizeHint')}
        onPointerDown={(event) => {
          if (event.button !== 0 || drag.current) return
          event.preventDefault()
          event.currentTarget.setPointerCapture(event.pointerId)
          const area = event.currentTarget
            .closest('form')
            ?.querySelector('textarea.prompt-input-textarea')
          const from =
            height ?? (area?.getBoundingClientRect().height || natural)
          drag.current = {
            id: event.pointerId,
            bottom: event.clientY + from,
            previous: height,
          }
        }}
        onPointerMove={(event) => {
          const active = drag.current
          if (active?.id === event.pointerId)
            onHeight(clamp(active.bottom - event.clientY))
        }}
        onPointerUp={finish}
        onPointerCancel={finish}
        onLostPointerCapture={finish}
        onDoubleClick={() => onHeight(undefined)}
      />
    </span>
  )
}
