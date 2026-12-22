// Base UI may keep its listbox mounted inside a hidden portal after a selection.
// Only an active overlay owns the arrow keys and Escape.
export function stageOverlayOpen(root: ParentNode = document) {
  const overlays = root.querySelectorAll<HTMLElement>(
    '[role="dialog"],[role="alertdialog"],dialog[open],[role="listbox"],[role="menu"]',
  )
  return Array.from(overlays).some(
    (node) =>
      !node.closest('[hidden],[inert],[aria-hidden="true"]') &&
      (typeof node.checkVisibility !== 'function' ||
        node.checkVisibility({ visibilityProperty: true })),
  )
}
