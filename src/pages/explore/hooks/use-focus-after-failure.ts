import { useEffect, useRef, type RefObject } from 'react'
import type { ChatComposerRef } from '@/components/chat/chat-composer'

/**
 * The buttons of a failure leave with it. The composer that takes its place,
 * at once or after the outline, takes the keyboard too.
 */
export function useFocusAfterFailure(
  composer: RefObject<ChatComposerRef | null>,
  failure: unknown,
  isOpening: boolean,
) {
  const failed = useRef(false)
  useEffect(() => {
    if (failure) failed.current = true
    else if (failed.current && composer.current) {
      failed.current = false
      if (document.activeElement === document.body) composer.current.focus()
    }
  }, [composer, failure, isOpening])
}
