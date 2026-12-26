import { useEffect, useState } from 'react'
import { prefersLessData } from '@/lib/idle'
import { onDemandPanel } from '../../components/on-demand-panel'
import { useCanvasState } from '../canvas-state'
import type { NodePickerPanelProps } from './panel'
import { useEarlyKeys } from './use-early-keys'

/** The list and its search: code that no graph needs to be shown. */
export const NodePickerPanel = onDemandPanel(async () => ({
  default: (await import('./panel')).NodePickerPanel,
}))

/** For the first sign of somebody at work on the canvas. */
export function warmNodePicker() {
  if (!prefersLessData()) void NodePickerPanel.preload()
}

/** How long it may take to load without a word. */
const QUIET_MS = 500

interface NodePickerProps extends NodePickerPanelProps {
  onDismissDrop: () => void
}

/** Stands in for the picker from the start: takes what is typed until the
 * search field is there, and clears a dropped connection however it ends. */
export function NodePicker({ onDismissDrop, ...props }: NodePickerProps) {
  const requested = useCanvasState((state) => !!state.picker)
  const [drawn, setDrawn] = useState(false)
  useEarlyKeys()

  useEffect(
    () =>
      useCanvasState.subscribe(({ picker }, { picker: previous }) => {
        if (picker !== previous && previous?.target.kind === 'drop')
          onDismissDrop()
      }),
    [onDismissDrop],
  )

  useEffect(() => {
    if (!requested || drawn) return
    const draw = () => setDrawn(true)
    // Slow or failed: the panel says so itself, and offers another try.
    const timer = window.setTimeout(draw, QUIET_MS)
    let current = true
    void NodePickerPanel.preload().then(() => {
      if (current) draw()
    })
    return () => {
      current = false
      window.clearTimeout(timer)
    }
  }, [requested, drawn])

  return drawn && <NodePickerPanel {...props} />
}
