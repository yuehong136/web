import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { Input } from '@/components/ui/input'

/** What names are cut to on the server. */
const MAX_LENGTH = 255

/**
 * A conversation's name, edited in its row. Enter and leaving the field save,
 * Escape gives up, and neither key counts while an input method composes.
 */
export function ConversationRenameField({
  name,
  label,
  error,
  onFinish,
}: {
  name: string
  label: string
  /** This name could not be saved; it waits here for another try. */
  error?: string
  /**
   * Called once: the name to save, or null to give up. `byKey` tells that the
   * keyboard is still here, and needs somewhere to go.
   */
  onFinish: (name: string | null, byKey: boolean) => void
}) {
  const [text, setText] = useState(name)
  const input = useRef<HTMLInputElement>(null)
  // Enter takes the field away, and that blurs it: only the first one counts.
  const finished = useRef(false)
  const failed = Boolean(error)
  useLayoutEffect(() => {
    // A failure must not pull the reader out of what they are doing now.
    if (failed && document.activeElement !== document.body) return
    input.current?.focus({ preventScroll: true })
    input.current?.select()
  }, [failed])
  const finish = (save: boolean, byKey: boolean) => {
    if (finished.current) return
    finished.current = true
    onFinish((save && text.trim()) || null, byKey)
  }
  // Collapsing the panel from the keyboard takes the field with it, and a
  // removed field is not blurred.
  const onRemoved = useEffectEvent(() => {
    if (text !== name) finish(true, false)
  })
  useEffect(() => {
    const field = input.current
    return () => {
      if (!field?.isConnected) onRemoved()
    }
  }, [])
  return (
    <Input
      ref={input}
      inputSize="sm"
      // Its border adds a pixel on each side of the row it stands in for.
      className="-my-px"
      aria-label={label}
      value={text}
      error={error}
      maxLength={MAX_LENGTH}
      enterKeyHint="done"
      onChange={(event) => setText(event.target.value)}
      onBlur={(event) => {
        // Switching to another window leaves the field as it is.
        if (document.activeElement === event.currentTarget) return
        // A name that failed is only tried again when asked for, or changed.
        if (failed && text === name) return
        finish(true, false)
      }}
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing || event.keyCode === 229) return
        if (event.key !== 'Enter' && event.key !== 'Escape') return
        event.preventDefault()
        // Escape would also close the panel this list is in on a phone.
        event.stopPropagation()
        finish(event.key === 'Enter', true)
      }}
    />
  )
}
