import * as React from 'react'
import { playExit } from './exit-picture'

/** Keeps the last open children while `open` is false. */
export const HeldContent = React.memo(
  ({ children }: { open: boolean; children: React.ReactNode }) => children,
  (_, next) => !next.open,
)
HeldContent.displayName = 'HeldContent'

/**
 * Content of a Base UI modal popup on its way out. Owners usually clear the
 * item in the update that closes the dialog, and some unmount the dialog with
 * it: the popup keeps showing the item, and its exit plays in both cases.
 */
export function LeavingContent({
  open,
  popup,
  children,
}: {
  open: boolean
  popup: React.RefObject<HTMLElement | null>
  children: React.ReactNode
}) {
  // React detaches the popup's own ref before this content is cleaned up.
  const portal = React.useRef<HTMLElement | null>(null)
  React.useEffect(() => {
    portal.current =
      popup.current?.closest<HTMLElement>('[data-base-ui-portal]') ?? null
  }, [popup])
  const leave = React.useEffectEvent(() => {
    if (open && portal.current) playExit(portal.current)
  })
  React.useLayoutEffect(() => () => leave(), [])
  return <HeldContent open={open}>{children}</HeldContent>
}
