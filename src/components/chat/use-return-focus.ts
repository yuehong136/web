import { useRef, type MouseEvent } from 'react'

/** WebKit does not focus a button on pointer click. Give the workspace a
 * stable return target before opening a dock or sheet moves focus away. */
export function withTriggerFocus(open: () => void) {
  return (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.focus({ preventScroll: true })
    open()
  }
}

/** A sheet may outlive its opener (e.g. a link inside a citation popup).
 * Save both the focused control and the popup trigger before initial focus.
 * Base UI owns the actual transfer, including focus-visible and scroll. */
export function useReturnFocus() {
  const targets = useRef<HTMLElement[]>([])

  return {
    initialFocus: () => {
      targets.current = getReturnFocusTargets()
      return true
    },
    finalFocus: () =>
      targets.current.find((target) => target.isConnected) ?? true,
  }
}

export function getReturnFocusTargets(): HTMLElement[] {
  const opener = document.activeElement
  if (!(opener instanceof HTMLElement) || opener === document.body) return []
  const popup = opener.closest<HTMLElement>('[role="dialog"][id]')
  const popupTrigger = popup
    ? Array.from(
        document.querySelectorAll<HTMLElement>('[aria-controls]'),
      ).find((element) =>
        element.getAttribute('aria-controls')?.split(/\s+/).includes(popup.id),
      )
    : // A menu closes in the same step, and its trigger lets go of it first.
      document.getElementById(
        opener.closest('[role="menu"]')?.getAttribute('aria-labelledby') ?? '',
      )
  return popupTrigger ? [opener, popupTrigger] : [opener]
}
