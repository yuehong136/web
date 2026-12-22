import { useEffect, useState } from 'react'
import type { SkillComparison } from '@/api/creative-experience'

export function useSkillPeek(enabled: boolean, stamp?: SkillComparison) {
  const [held, press] = useState<SkillComparison>()
  const peeking = enabled && !!stamp && held === stamp
  useEffect(() => {
    if (!enabled || !stamp) return
    function start(e: KeyboardEvent) {
      if (
        e.isComposing ||
        e.key !== '\\' ||
        e.repeat ||
        e.altKey ||
        e.metaKey ||
        e.ctrlKey ||
        e.defaultPrevented ||
        !(e.target instanceof Element) ||
        e.target.closest(
          'input,textarea,select,[contenteditable=true],[role=slider],[role=combobox],[role=listbox],[role=menu]',
        ) ||
        document.querySelector(
          '[role=dialog],[role=alertdialog],dialog[open],[role=listbox],[data-popup-open]',
        )
      )
        return
      e.preventDefault()
      press(stamp)
    }
    const release = () => press(undefined)
    const up = (e: KeyboardEvent) => {
      if (e.key === '\\' || e.code === 'Backslash') release()
    }
    window.addEventListener('keydown', start)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', release)
    document.addEventListener('visibilitychange', release)
    return () => {
      window.removeEventListener('keydown', start)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', release)
      document.removeEventListener('visibilitychange', release)
      release()
    }
  }, [enabled, stamp])
  return { peeking, press: (yes: boolean) => press(yes ? stamp : undefined) }
}
