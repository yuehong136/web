import { useEffect, type RefObject } from 'react'
import { isEditableKeyboardTarget } from '@/lib/commands/keyboard'
import { useUIStore } from '@/stores/ui'
import type { ChatComposerRef } from './chat-composer'
import { OPEN_LAYER } from './open-layer'

/**
 * `/` goes to the draft from anywhere on the page. It is a single key, so it
 * does nothing while something is being typed, and can be switched off.
 */
export function useComposerShortcut(
  composer: RefObject<ChatComposerRef | null>,
) {
  const enabled = useUIStore((state) => state.composerShortcut)
  useEffect(() => {
    if (!enabled) return
    const focus = (event: KeyboardEvent) => {
      if (
        event.key !== '/' ||
        event.defaultPrevented ||
        event.isComposing ||
        event.repeat ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        isEditableKeyboardTarget(event.target) ||
        document.querySelector(OPEN_LAYER)
      )
        return
      const input = composer.current?.inputElement
      if (!input || input.disabled) return
      event.preventDefault()
      composer.current?.focus()
    }
    document.addEventListener('keydown', focus)
    return () => document.removeEventListener('keydown', focus)
  }, [composer, enabled])
}
