import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { FPS } from './timeline'
import { hasDraft, type ScreenStore } from './screening-model'

// Commands only seek on an explicit edit. Decoded frames update the ruler without
// seeking the decoder back, even when a second (shorter) movie is on screen.
export function useScreeningClock(
  store: ScreenStore,
  src: string,
  sound: 'a' | 'b' | 'off',
  other?: string,
) {
  const player = useRef<HTMLVideoElement>(null)
  const reference = useRef<HTMLVideoElement>(null)
  const [failure, fail] = useState(false)
  // Silence the outgoing feed first. Switching mixes must not restart either
  // decoder or touch the shared transport, loop or B's annotation range.
  useLayoutEffect(() => {
    const a = reference.current
    const b = player.current
    if (sound === 'a' && a) {
      if (b) b.muted = true
      a.muted = false
    } else {
      if (a) a.muted = true
      if (b) b.muted = sound !== 'b'
    }
  }, [src, other, sound])
  useLayoutEffect(() => {
    const main = player.current,
      second = reference.current
    if (!main) return
    let serial = 0
    let closed = false
    let tick = 0
    function position(el: HTMLVideoElement, seconds: number) {
      if (el.readyState < 1) return
      const limit = Math.max(0, el.duration - 0.5 / FPS)
      const next = Math.min(seconds, limit)
      if (Math.abs(el.currentTime - next) > 0.1 / FPS) el.currentTime = next
    }
    function set(play: boolean) {
      if (closed || !main) return
      const action = ++serial
      const { frame } = store.getState()
      const seconds = (frame + 0.125) / FPS
      for (const el of [main, second]) {
        if (!el) continue
        if (!play) el.pause()
        position(el, seconds)
        if (play && (el !== second || seconds < el.duration)) {
          el.play()?.catch((e: unknown) => {
            if (
              closed ||
              serial !== action ||
              (e instanceof DOMException && e.name === 'AbortError')
            )
              return
            store.setState({ playing: false })
            fail(true)
          })
        }
      }
    }
    function follow() {
      const s = store.getState()
      if (!main || closed || !s.playing) return
      const frame = Math.floor(main.currentTime * FPS + 0.0001)
      if (s.spot && frame >= s.spot.end) {
        s.preview(s.spot)
        return
      }
      if (!s.spot && s.loop && s.range && frame >= s.range.end) {
        s.seek(s.range.start, true)
        return
      }
      if (frame >= s.frames || main.ended) {
        s.seek(s.frames - 1)
        return
      }
      if (
        second &&
        Math.abs(main.currentTime - second.currentTime) > 1 / FPS &&
        main.currentTime < second.duration
      )
        position(second, main.currentTime)
      if (frame !== s.frame) store.setState({ frame })
      tick = requestAnimationFrame(follow)
    }
    const sync = () => {
      cancelAnimationFrame(tick)
      const { playing } = store.getState()
      set(playing)
      if (playing) tick = requestAnimationFrame(follow)
    }
    const finish = () => {
      const { playing, seek, frames, range, loop, spot, preview } =
        store.getState()
      if (playing && main?.ended) {
        if (spot) preview(spot)
        else if (loop && range) seek(range.start, true)
        else seek(frames - 1)
      }
    }
    const stop = () => {
      if (document.hidden) store.setState({ playing: false })
    }
    main.addEventListener('ended', finish)
    main.addEventListener('loadedmetadata', sync)
    second?.addEventListener('loadedmetadata', sync)
    document.addEventListener('visibilitychange', stop)
    const off = store.subscribe((s, before) => {
      if (!s.playing && s.spot) store.setState({ spot: null })
      if (s.serial !== before.serial || s.playing !== before.playing) sync()
    })
    sync()
    return () => {
      closed = true
      off()
      cancelAnimationFrame(tick)
      main.removeEventListener('ended', finish)
      main.removeEventListener('loadedmetadata', sync)
      second?.removeEventListener('loadedmetadata', sync)
      document.removeEventListener('visibilitychange', stop)
      main.pause()
      second?.pause()
    }
  }, [store, src, other])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        e.defaultPrevented ||
        e.isComposing ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        !(e.target instanceof HTMLElement) ||
        e.target.closest(
          'input:not([type=range]),textarea,select,[contenteditable=true],[role=combobox],[role=listbox],[role=menu]',
        ) ||
        document.querySelector('[role=dialog],[role=alertdialog],dialog[open]')
      )
        return
      const s = store.getState()
      const k = e.key.toLowerCase()
      if (k === 'escape') {
        store.setState({
          playing: false,
          loop: false,
          tool: 'move',
          selected: '',
          ...(!hasDraft(s) ? { range: null } : {}),
        })
        e.preventDefault()
        return
      }
      if (s.frames < 2) return
      const adjusting = e.target.closest(
        'input[type=range],[role=slider],[role=radio]',
      )
      if (
        adjusting &&
        k !== 'i' &&
        k !== 'o' &&
        !(k === ' ' && e.target.closest('.rv-rail-bar,.rv-local-seek'))
      )
        return
      if (k === ' ' && !e.target.closest('button,a')) {
        if (!e.repeat) s.toggle()
      } else if (k === 'arrowleft' || k === 'arrowright')
        s.seek(s.frame + (e.shiftKey ? FPS : 1) * (k === 'arrowleft' ? -1 : 1))
      else if (k === 'i' || k === 'o') s.mark(k === 'i' ? 'in' : 'out')
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [store])
  return { player, reference, failure, fail }
}
