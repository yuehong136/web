import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { apiClient } from '@/api/client'
import { conversationAPI, MAX_TRANSCRIPTION_BYTES } from '@/api/conversation'

const formats = [
  ['audio/webm;codecs=opus', 'webm'],
  ['audio/ogg;codecs=opus', 'ogg'],
  ['audio/mp4', 'm4a'],
  ['audio/webm', 'webm'],
] as const

type Capture = {
  controller: AbortController
  requested?: boolean
  stream?: MediaStream
  recorder?: MediaRecorder
}
type Phase = 'idle' | 'requesting' | 'recording' | 'transcribing'
type Failure = 'microphoneError' | 'transcriptionError'

function release(capture: Capture) {
  const recorder = capture.recorder
  if (recorder) {
    recorder.ondataavailable = recorder.onstop = recorder.onerror = null
    if (recorder.state !== 'inactive') recorder.stop()
  }
  capture.stream?.getTracks().forEach((track) => track.stop())
  capture.stream = undefined
  capture.recorder = undefined
}

/** One capture belongs to the draft and authenticated account that started it. */
export function useChatTranscription(
  scope: string | undefined,
  onTranscript: (text: string) => void,
) {
  const [phase, setPhase] = useState<Phase>('idle')
  const [error, setError] = useState<Failure>()
  const active = useRef<Capture | null>(null)
  const apply = useRef(onTranscript)
  useLayoutEffect(() => {
    apply.current = onTranscript
  }, [onTranscript])

  const cancel = useCallback(() => {
    const previous = active.current
    active.current = null
    if (previous) {
      previous.controller.abort()
      release(previous)
    }
    setPhase('idle')
    setError(undefined)
  }, [])
  useLayoutEffect(() => cancel, [scope, cancel])

  const format =
    scope &&
    typeof MediaRecorder !== 'undefined' &&
    typeof MediaRecorder.isTypeSupported === 'function' &&
    typeof navigator.mediaDevices?.getUserMedia === 'function' &&
    formats.find(([mime]) => MediaRecorder.isTypeSupported(mime))

  const start = async () => {
    if (!format || active.current) return
    const [mimeType, extension] = format
    const owner = apiClient.captureOwner()
    const capture: Capture = { controller: new AbortController() }
    const current = () => {
      if (active.current !== capture) return false
      if (owner()) return true
      cancel()
      return false
    }
    const fail = (reason: Failure) => {
      if (!current()) return
      cancel()
      setError(reason)
    }
    active.current = capture
    setError(undefined)
    setPhase('requesting')
    try {
      capture.stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
      })
      if (!current()) {
        release(capture)
        return
      }
      const recorder = new MediaRecorder(capture.stream, { mimeType })
      capture.recorder = recorder
      const pieces: Blob[] = []
      let size = 0
      recorder.onerror = () => fail('microphoneError')
      recorder.ondataavailable = ({ data }) => {
        if (!current() || !data.size) return
        size += data.size
        if (size > MAX_TRANSCRIPTION_BYTES) fail('transcriptionError')
        else pieces.push(data)
      }
      recorder.onstop = async () => {
        if (!current()) return
        release(capture)
        if (!capture.requested) {
          fail('microphoneError')
          return
        }
        if (!size) {
          fail('transcriptionError')
          return
        }
        setPhase('transcribing')
        try {
          const file = new File(pieces, `voice.${extension}`, {
            type: mimeType,
          })
          const text = await conversationAPI.transcribeAudio(file, {
            signal: capture.controller.signal,
          })
          if (current()) {
            active.current = null
            setPhase('idle')
            apply.current(text)
          }
        } catch {
          fail('transcriptionError')
        }
      }
      recorder.start(1000)
      setPhase('recording')
    } catch {
      fail('microphoneError')
    }
  }

  const stop = () => {
    const capture = active.current
    if (capture?.recorder?.state === 'recording') {
      capture.requested = true
      setPhase('transcribing')
      capture.recorder.stop()
    }
  }

  return { available: Boolean(format), phase, error, start, stop, cancel }
}
