import { useState } from 'react'
import { lazyPanel } from '@/components/ui/lazy-panel'
import { useViewPreferences } from '../view-preferences'

const MiniMapPanel = lazyPanel(
  async () => ({ default: (await import('./panel')).MiniMapPanel }),
  // It fades in when it is there; the flow does not wait for it.
  <></>,
  'absolute right-space-md bottom-space-md z-10',
)

/** The map in the corner of the canvas, while it is switched on. */
export function CanvasMiniMap() {
  const open = useViewPreferences((state) => state.miniMap)
  const [shown, setShown] = useState(open)
  if (open && !shown) setShown(true)
  return (
    shown && <MiniMapPanel leaving={!open} onLeft={() => setShown(false)} />
  )
}
