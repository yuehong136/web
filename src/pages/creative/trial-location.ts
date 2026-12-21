import { useSearchParams } from 'react-router-dom'

export type Origin = { pid: string; bid: string; request: string }
export function parseOrigin(text: string | null): Origin | undefined {
  if (!text || !/^[0-9a-f]{32}\.[0-9a-f]{32}\.[0-9a-f]{32}$/.test(text)) return
  const [pid, bid, request] = text.split('.')
  return { pid, bid, request }
}
/** An opaque, non-authorizing lookup address only. Never persist prompt text, pins, or consent. */
export function useTrialLocation() {
  const [query, set] = useSearchParams()
  const origin = parseOrigin(query.get('trial'))
  const remember = (key?: Origin) => {
    const params = new URLSearchParams(query)
    if (key) params.set('trial', [key.pid, key.bid, key.request].join('.'))
    else params.delete('trial')
    const path = window.location.pathname
    const options = { replace: true, preventScrollReset: true }
    void set(params, options)
    // Only roll back this exact navigation on a definitive server rejection.
    return () => {
      if (
        window.location.pathname === path &&
        new URLSearchParams(window.location.search).toString() ===
          params.toString()
      )
        void set(query, options)
    }
  }
  return { origin, remember }
}
