import { useEffect, useState } from 'react'
import { useBlocker } from 'react-router-dom'
import { ROUTES } from '@/constants'

// A studio is one history entry even while a text dialog is open. The router
// supports a single blocker, so nested editors only report whether they changed.
export function useVersionGuard(changed: boolean) {
  const [textChanged, setTextChanged] = useState(false)
  const [pending, setPending] = useState<() => void>()
  const dirty = changed || textChanged
  const blocker = useBlocker(
    ({ nextLocation }) => dirty && nextLocation.pathname !== ROUTES.LOGIN,
  )
  const navigating = blocker.state === 'blocked'

  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  function request(action: () => void) {
    if (dirty) setPending(() => action)
    else action()
  }
  function cancel() {
    setPending(undefined)
    if (navigating) blocker.reset()
  }
  function confirm() {
    setPending(undefined)
    if (navigating) blocker.proceed()
    else pending?.()
  }
  return {
    open: navigating || !!pending,
    request,
    cancel,
    confirm,
    setTextChanged,
  }
}

export type TextGuard = Pick<
  ReturnType<typeof useVersionGuard>,
  'request' | 'setTextChanged'
>
