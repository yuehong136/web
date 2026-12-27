import { useEffect, useRef, useState } from 'react'
import { apiClient } from '@/api/client'
import { modelProvidersAPI } from '@/api/llm-providers'

type Grant = Exclude<
  Awaited<ReturnType<typeof modelProvidersAPI.startAimlapiAuthorization>>,
  { status: 'disabled' }
>
type Outcome =
  | 'idle'
  | 'starting'
  | 'disabled'
  | 'expired'
  | 'denied'
  | 'cancelled'
  | 'failed'
type State =
  | { step: Outcome }
  | { step: 'waiting'; grant: Grant; blocked: boolean; checking: boolean }

function stop(controller: AbortController, popup: Window | null) {
  controller.abort()
  popup?.close()
}

// The form unmounts this control when its owner, endpoint or key changes.
export function useAimlapiAuthorization(onKey: (key: string) => void) {
  const [state, setState] = useState<State>({ step: 'idle' })
  const active = useRef<{ stop: () => void; check: () => void } | null>(null)
  useEffect(
    () => () => {
      active.current?.stop()
      active.current = null
    },
    [],
  )

  async function start() {
    if (active.current) return
    const sameOwner = apiClient.captureOwner()
    const controller = new AbortController()
    const signal = controller.signal
    let popup: Window | null = null
    let next: number | undefined, expires: number | undefined
    const session = {
      stop: () => {
        window.clearTimeout(next)
        window.clearTimeout(expires)
        stop(controller, popup)
      },
      check: (): void => {},
    }
    active.current = session
    function end(step: Outcome) {
      if (active.current !== session) return
      active.current = null
      session.stop()
      setState({ step })
    }
    function current() {
      if (!sameOwner()) end('cancelled')
      return !signal.aborted
    }
    setState({ step: 'starting' })
    try {
      popup = window.open('about:blank', '_blank', 'popup,width=580,height=720')
      if (popup) popup.opener = null
    } catch {
      popup?.close()
      popup = null
    }
    try {
      const grant = await modelProvidersAPI.startAimlapiAuthorization(signal)
      if (!current()) return
      if ('status' in grant) return end('disabled')
      if (popup?.closed) return end('cancelled')
      popup?.location.replace(grant.verification_uri)
      const deadline = Date.now() + grant.expires_in * 1000
      const waiting = {
        step: 'waiting',
        grant,
        blocked: !popup,
        checking: false,
      } as const
      setState(waiting)
      let checking = false
      const poll = async () => {
        if (!current() || checking) return
        if (Date.now() >= deadline) return end('expired')
        checking = true
        window.clearTimeout(next)
        setState({ ...waiting, checking: true })
        try {
          const result = await modelProvidersAPI.pollAimlapiAuthorization(
            grant.request_id,
            signal,
          )
          if (!current()) return
          if (Date.now() >= deadline) return end('expired')
          if (result.status === 'ready') {
            end('idle')
            onKey(result.api_key)
          } else if (result.status !== 'pending') {
            end(result.status)
          } else if (popup?.closed) {
            end('cancelled')
          } else {
            checking = false
            setState(waiting)
            next = window.setTimeout(poll, grant.interval * 1000)
          }
        } catch {
          if (current()) end('failed')
        }
      }
      session.check = () => void poll()
      expires = window.setTimeout(() => end('expired'), grant.expires_in * 1000)
      next = window.setTimeout(poll, grant.interval * 1000)
    } catch {
      if (current()) end('failed')
    }
  }

  return {
    state,
    start,
    check: () => active.current?.check(),
    cancel: () => {
      active.current?.stop()
      active.current = null
      setState({ step: 'idle' })
    },
  }
}
