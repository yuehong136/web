import { useEffect, useEffectEvent, useState } from 'react'

/** The app's dialogs, and whatever else makes the page behind it inert: the
 * command palette, sheets and viewers. */
const OPEN_DIALOG = 'dialog[open], [role="alertdialog"], [data-base-ui-inert]'

/**
 * Takes files dropped anywhere on the page. Returns how many are being
 * dragged over it, 0 for none. A dialog that is open has its own drop area.
 */
export function usePageDrop(onDrop: (transfer: DataTransfer) => void) {
  const [count, setCount] = useState(0)
  const receive = useEffectEvent(onDrop)

  useEffect(() => {
    const take = (event: DragEvent) => {
      const transfer = event.dataTransfer
      if (!transfer?.types.includes('Files')) return null
      const missed = document.querySelector(OPEN_DIALOG)
      // Beside the dialog's drop area nothing happens; left to itself, the
      // browser would leave the page to open the file.
      if (missed && !event.defaultPrevented) transfer.dropEffect = 'none'
      event.preventDefault()
      return missed ? null : transfer
    }
    const dragOver = (event: DragEvent) => {
      const transfer = take(event)
      if (!transfer) return
      transfer.dropEffect = 'copy'
      setCount(
        Math.max(
          1,
          [...transfer.items].filter((item) => item.kind === 'file').length,
        ),
      )
    }
    const dragLeave = (event: DragEvent) => {
      // Moving between elements also leaves one; only the window has no next.
      if (!event.relatedTarget) setCount(0)
    }
    const drop = (event: DragEvent) => {
      setCount(0)
      const transfer = take(event)
      if (transfer) receive(transfer)
    }
    window.addEventListener('dragenter', dragOver)
    window.addEventListener('dragover', dragOver)
    window.addEventListener('dragleave', dragLeave)
    window.addEventListener('drop', drop)
    return () => {
      window.removeEventListener('dragenter', dragOver)
      window.removeEventListener('dragover', dragOver)
      window.removeEventListener('dragleave', dragLeave)
      window.removeEventListener('drop', drop)
    }
  }, [])

  return count
}
