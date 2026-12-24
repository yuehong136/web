import { createStore } from 'zustand/vanilla'

interface AutoRead {
  answerId: string
  audio: HTMLAudioElement
}

/** The answer that is to be read aloud by itself, until its row takes it. */
export const autoReadStore = createStore<{ next: AutoRead | null }>(() => ({
  next: null,
}))

/** 20 ms of silence: a WAV header, and samples in the middle of their range. */
const SILENCE = `data:audio/wav;base64,UklGRsQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YaAAAACA${'gICA'.repeat(53)}`

/**
 * Asks the browser whether the coming answer may be read aloud by itself.
 *
 * Call it in the gesture that sends the question. A browser lets sound start
 * without a gesture only under conditions of its own, and Safari decides for
 * each audio element, so an element plays a moment of silence now and the
 * answer later. Where that is refused the answer is not read, and no speech is
 * made for nothing: the button under the answer still reads it.
 */
export function prepareAutoRead() {
  const audio = new Audio(SILENCE)
  const allowed = audio.play().then(
    () => true,
    () => false,
  )
  return {
    /** The answer is complete: its row reads it, once. */
    read: async (answerId: string) => {
      if (!(await allowed)) return
      // The end of the silence is not the end of the answer.
      audio.pause()
      const next = { answerId, audio }
      autoReadStore.setState({ next })
      // An answer that is not on screen now is not read when it is opened later.
      setTimeout(() => {
        if (autoReadStore.getState().next === next)
          autoReadStore.setState({ next: null })
      }, 3000)
    },
  }
}
