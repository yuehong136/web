import { useState } from 'react'
import { useLeaveGuard } from '@/hooks/use-leave-guard'

// A studio is one history entry even while a text dialog is open. The router
// supports a single blocker, so nested editors only report whether they changed.
export function useVersionGuard(changed: boolean) {
  const [textChanged, setTextChanged] = useState(false)
  const [pending, setPending] = useState<() => void>()
  const dirty = changed || textChanged
  const navigation = useLeaveGuard(dirty, { holdQuery: true })

  function request(action: () => void) {
    if (dirty) setPending(() => action)
    else action()
  }
  function cancel() {
    setPending(undefined)
    navigation.stay()
  }
  function confirm() {
    setPending(undefined)
    if (navigation.held) navigation.leave()
    else pending?.()
  }
  return {
    open: navigation.held || !!pending,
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
