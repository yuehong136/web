import type { ComponentType } from 'react'
import { lazyPanel } from '@/components/ui/lazy-panel'

/**
 * A sheet or dialog of the editor whose code loads when it is first drawn.
 * "Loading" and "failed, retry" show at the top right, where the sheets open:
 * where the panel is drawn there is only the canvas, which fills the page.
 */
export function onDemandPanel<Props extends object>(
  load: () => Promise<{ default: ComponentType<Props> }>,
) {
  return lazyPanel(
    load,
    undefined,
    'fixed top-(--editor-top) right-space-md z-50 mt-space-md rounded-radius-lg border border-line-subtle bg-raised p-space-md shadow-elevation-medium',
  )
}
