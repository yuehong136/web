import { useEffect } from 'react'
import {
  closeNodePicker,
  setPickerQuery,
  useCanvasState,
} from '../canvas-state'

/** In the picker, or in what is drawn while it loads or when that failed. */
const inPicker = ({ target }: Event) =>
  target instanceof Element && !!target.closest('output, [data-node-picker]')

function onPointerDown(event: Event) {
  if (!inPicker(event)) closeNodePicker()
}

function onKeyDown(event: KeyboardEvent) {
  const { key } = event
  if (event.ctrlKey || event.metaKey || event.altKey || inPicker(event)) return
  const query = useCanvasState.getState().pickerQuery
  if (key === 'Escape') closeNodePicker()
  else if (key === 'Backspace') setPickerQuery(query.slice(0, -1))
  // The key that opened the picker may still be down.
  else if (key.length === 1) setPickerQuery(event.repeat ? query : query + key)
  else if (!/^(Enter|Delete|Arrow)/.test(key)) return
  event.preventDefault()
  event.stopPropagation()
}

/**
 * From the request for a picker until the focus is in it, keys are meant for
 * its search field, not for the canvas or the button behind it.
 */
export function useEarlyKeys() {
  const request = useCanvasState((state) => state.picker)
  useEffect(() => {
    if (!request) return
    const stop = new AbortController()
    const options = { capture: true, signal: stop.signal }
    window.addEventListener('keydown', onKeyDown, options)
    window.addEventListener('pointerdown', onPointerDown, options)
    window.addEventListener(
      'focusin',
      (event) => {
        if (inPicker(event)) stop.abort()
      },
      options,
    )
    return () => stop.abort()
  }, [request])
}
