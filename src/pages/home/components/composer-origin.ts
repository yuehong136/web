/** Where the welcome composer sat when the first message left it. */
export interface ComposerOrigin {
  top: number
  /** The draft had focus; the docked composer takes it over. */
  focused: boolean
}

/** Reads the welcome composer's position just before the view switches. */
export function readComposerOrigin(
  element: HTMLElement | null,
): ComposerOrigin | null {
  if (!element) return null
  return {
    top: element.getBoundingClientRect().top,
    focused: element.contains(document.activeElement),
  }
}
