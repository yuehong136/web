import { useEffect, useState } from 'react'
import { dismissNodeForm } from '../canvas/canvas-state'
import {
  rememberOverview,
  useViewPreferences,
} from '../canvas/view-preferences'
import { EditorOverview } from '../components/editor-overview'

/** On less than this the overview would take the canvas its room. */
const isRoomy = () =>
  window.matchMedia?.('(min-width: 1024px)')?.matches ?? true

/**
 * Whether the overview stands beside the canvas. It comes by itself with an
 * agent that has something to tell, and after a run, and stays away once it
 * was closed. It never comes or goes while somebody edits.
 */
export function useEditorOverview({
  worthReading,
  ran,
  closeRun,
}: {
  /** Undefined until that is known. */
  worthReading?: boolean
  /** The canvas was run since it was opened. */
  ran: boolean
  closeRun: () => void
}) {
  const hidden = useViewPreferences((state) => state.overviewHidden)
  const [open, setOpen] = useState(false)
  const [covered, setCovered] = useState(false)
  const shown = open && !covered

  const [known, setKnown] = useState<{ read: boolean; ran: boolean }>({
    read: false,
    ran: false,
  })
  const read = worthReading !== undefined
  if (known.read !== read || known.ran !== ran) {
    setKnown({ read, ran })
    const news = (!known.read && worthReading) || (!known.ran && ran)
    if (news && !hidden && isRoomy()) setOpen(true)
  }

  // While the agent is being read, so the column does not open on nothing.
  useEffect(() => void EditorOverview.preload(), [])

  const toggle = () => {
    rememberOverview(!shown)
    setOpen(!shown)
    if (!shown && covered) {
      closeRun()
      dismissNodeForm()
    }
  }

  /** From inside: the focus goes to what opens it again. */
  const close = () => {
    toggle()
    document
      .querySelector<HTMLElement>('[data-overview-toggle], [data-editor-menu]')
      ?.focus()
  }

  return { open, shown, toggle, close, setCovered }
}
