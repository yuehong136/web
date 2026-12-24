import { useEffect, useEffectEvent } from 'react'
import type { Channel } from '@/api/creative-performance'
import { isDirty, type DeskStore } from '@/pages/creative/desk'
import { stageOverlayOpen } from '@/pages/creative/stage/shortcuts'
import { looks, type Look } from '@/pages/creative/stage/use-duo'

type Keys = {
  store: DeskStore
  frame: number
  lane: Channel
  paired: boolean
  compared: boolean
  review: boolean
  immersive: boolean
  editor: boolean
  closeEditor: () => void
  save: () => void
  play: () => void
  seek: (frame: number) => void
  toggleKey: (lane: Channel) => void
  look: (view: Look) => void
  expand: (on: boolean) => void
  pair: (mode: false) => void
  preview: (candidate: null) => void
  list: (open: boolean) => void
}

export function useStageKeys(s: Keys) {
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.defaultPrevented || e.isComposing || e.altKey || stageOverlayOpen())
      return
    const el = e.target
    if (
      !(el instanceof HTMLElement) ||
      el.closest(
        'input,textarea,select,[contenteditable=true],[role=slider],[role=combobox]',
      )
    )
      return
    const command = e.metaKey || e.ctrlKey
    const key = e.key.toLowerCase()
    const view = looks[key]
    if (command && key === 's') {
      e.preventDefault()
      if (isDirty(s.store.getState())) s.save()
    } else if (command && key === 'z') {
      e.preventDefault()
      s.preview(null)
      s.store.getState().undo(e.shiftKey)
    } else if (!command) {
      if (key === ' ' && !el.closest('button,a,[role=button]')) {
        e.preventDefault()
        if (!e.repeat) s.play()
      } else if (key === 'arrowleft' || key === 'arrowright') {
        e.preventDefault()
        s.seek(
          s.frame + (key === 'arrowright' ? 1 : -1) * (e.shiftKey ? 10 : 1),
        )
      } else if (key === 'k' && !e.repeat) s.toggleKey(s.lane)
      else if (key === 'f' && !e.repeat) s.expand(!s.immersive)
      else if (s.paired && view && !e.repeat) s.look(view)
      else if (key === 'escape') {
        if (s.immersive) s.expand(false)
        else if (s.editor) s.closeEditor()
        else if (s.paired) s.preview(null)
        else if (s.compared) s.pair(false)
        else if (s.review) s.preview(null)
        else s.list(false)
      }
    }
  })
  useEffect(() => {
    const handler = (e: KeyboardEvent) => onKey(e)
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])
}
