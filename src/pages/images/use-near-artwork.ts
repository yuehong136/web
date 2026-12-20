import { useEffect, useRef, useState } from 'react'

// A layer set can hold a hundred full-size private files. Materialize only
// the covers or filmstrip entries the user reaches, including a small buffer.
export function useNearArtwork<T extends HTMLElement>() {
  const root = useRef<T>(null)
  const [visible, setVisible] = useState(
    typeof IntersectionObserver === 'undefined',
  )
  useEffect(() => {
    if (!root.current || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setVisible(true)
          observer.disconnect()
        }
      },
      { rootMargin: '240px' },
    )
    observer.observe(root.current)
    return () => observer.disconnect()
  }, [])
  return { root, visible }
}
