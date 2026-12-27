import { useCallback, useSyncExternalStore } from 'react'

const matches = (query: string) =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia(query).matches

/** Follows a media query; false where the browser cannot answer (tests, SSR). */
export function useMediaQuery(query: string) {
  const subscribe = useCallback(
    (listener: () => void) => {
      if (typeof window.matchMedia !== 'function') return () => {}
      const media = window.matchMedia(query)
      media.addEventListener('change', listener)
      return () => media.removeEventListener('change', listener)
    },
    [query],
  )
  const read = useCallback(() => matches(query), [query])
  return useSyncExternalStore(subscribe, read, () => false)
}

/** The other side of Tailwind's `md:`, where the shell hides its sidebar. */
export const PHONE_QUERY = '(width < 48rem)'

/** For code that only prepares what a phone will show; render with the hook. */
export const isPhone = () => matches(PHONE_QUERY)

/** Page heads fold and wide tables turn into rows here. */
export const useIsPhone = () => useMediaQuery(PHONE_QUERY)

/** Beside the shell's sidebar a title bar has no room for every label here. */
export const useIsTight = () => useMediaQuery('(width < 80rem)')
