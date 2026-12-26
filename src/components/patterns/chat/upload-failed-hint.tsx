import type { ReactNode } from 'react'

/**
 * Under a composer that waits for a failed upload to be retried or removed.
 * With the tray closed it is the way back to the file.
 */
export function UploadFailedHint({
  trayOpen,
  onOpenTray,
  children,
}: {
  trayOpen: boolean
  onOpenTray: () => void
  children: ReactNode
}) {
  return trayOpen ? (
    <output className="text-danger-fg">{children}</output>
  ) : (
    <button
      type="button"
      className="text-danger-fg underline underline-offset-2"
      onClick={onOpenTray}
    >
      {children}
    </button>
  )
}
