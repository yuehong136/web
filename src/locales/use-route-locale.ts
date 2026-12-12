import { useEffect, useRef, useState } from 'react'
import { createRouteLocaleScope, normalizeLocale } from './i18n'

/** Releases even an in-flight override when its route leaves the tree. */
export const useRouteLocale = (locale: unknown) => {
  const requested = normalizeLocale(locale)
  const [settled, setSettled] = useState<typeof requested>()
  const scope = useRef<ReturnType<typeof createRouteLocaleScope> | undefined>(
    undefined,
  )
  useEffect(() => {
    const activeScope = createRouteLocaleScope()
    scope.current = activeScope
    return () => {
      scope.current = undefined
      void activeScope.dispose().catch(() => undefined)
    }
  }, [])
  useEffect(() => {
    let active = true
    const finish = () => {
      if (active) setSettled(requested)
    }
    // Consumers that persist translated text wait until the override has
    // loaded or the runtime has rolled back to the previous language.
    void scope.current?.set(requested).then(finish, finish)
    return () => {
      active = false
    }
  }, [requested])
  return settled === requested
}
