/**
 * Panels of Base UI disclosures. They open to a measured height, held in a
 * variable that each primitive names after itself, and settle on `auto`. It is
 * a transition so that a second press turns around from the current height.
 * Padding and margins belong on an element inside: on the panel they would
 * stay visible at height zero and jump at the end.
 */
export const disclosurePanelClass =
  'flow-root min-w-0 overflow-clip [overflow-clip-margin:var(--space-xs)] transition-[height,opacity] duration-(--motion-panel) ease-(--ease-out) data-starting-style:h-0 data-starting-style:opacity-0 data-ending-style:h-0 data-ending-style:opacity-0'
