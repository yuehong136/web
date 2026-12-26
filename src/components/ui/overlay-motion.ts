/**
 * Base UI marks a closing popup with data-ending-style until its animations
 * finish. Keep the origin on the animated surface, below its positioner.
 * Motion tokens resolve to zero for the app's reduced motion setting.
 */
const floating =
  'origin-(--transform-origin) data-[open]:animate-in data-[open]:fade-in-0 data-[open]:zoom-in-96 data-[ending-style]:animate-out data-[ending-style]:fade-out-0 data-[ending-style]:zoom-out-96 data-[side=bottom]:slide-in-from-top-1 data-[side=top]:slide-in-from-bottom-1 data-[side=left]:slide-in-from-right-1 data-[side=right]:slide-in-from-left-1 ease-(--ease-out) data-[ending-style]:ease-(--ease-in) motion-reduce:animate-none'

export const popoverMotionClass = `${floating} duration-(--motion-menu)`
export const dropdownMotionClass = popoverMotionClass
export const contextMenuMotionClass = popoverMotionClass
export const selectMotionClass = popoverMotionClass
export const tooltipMotionClass = `${floating} duration-(--motion-fast) data-[instant]:animate-none`

export const scrimMotionClass =
  'animate-in fade-in-0 data-[ending-style]:animate-out data-[ending-style]:pointer-events-none data-[ending-style]:fade-out-0 data-[ending-style]:fill-mode-forwards duration-(--motion-panel) ease-(--ease-out) motion-reduce:animate-none'

/** Panels hold their last frame until they unmount, and let clicks through. */
export const dialogPanelMotionClass =
  'animate-in fade-in-0 zoom-in-96 data-[ending-style]:animate-out data-[ending-style]:fade-out-0 data-[ending-style]:pointer-events-none data-[ending-style]:zoom-out-96 data-[ending-style]:fill-mode-forwards duration-(--motion-panel) ease-(--ease-out) data-[ending-style]:ease-(--ease-in) motion-reduce:animate-none'

export const sidePanelMotionClass =
  'animate-in slide-in-from-right data-[ending-style]:animate-out data-[ending-style]:slide-out-to-right data-[ending-style]:fill-mode-forwards duration-(--motion-panel) ease-(--ease-out) data-[ending-style]:ease-(--ease-in) motion-reduce:animate-none'

export const sheetMotionClass =
  'data-[open]:animate-in data-[ending-style]:animate-out duration-(--motion-panel) ease-(--ease-out) data-[ending-style]:ease-(--ease-in) motion-reduce:animate-none'

/** A toolbar that docks at the bottom edge while something is selected. */
export const dockMotionClass =
  'animate-in fade-in-0 slide-in-from-bottom-4 data-[ending-style]:animate-out data-[ending-style]:fade-out-0 data-[ending-style]:slide-out-to-bottom-4 data-[ending-style]:fill-mode-forwards duration-(--motion-panel) ease-(--ease-out) data-[ending-style]:ease-(--ease-in) motion-reduce:animate-none'
