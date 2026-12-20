import { useMemo } from 'react'
import type { Clip } from '@/api/creative-document'
import { dialogue, RATE } from './dialogue-clock'
import { useObjectUrl } from './media'

function stamp(sample: number, web: boolean) {
  const ms = Math.round((sample * 1000) / RATE)
  const time = new Date(ms).toISOString().slice(11, 23)
  return web ? time : time.replace('.', ',')
}

// Keep the two sidecars byte-aligned with the backend's frozen edit.
export function captionFile(clips: Clip[], web: boolean) {
  const body = dialogue({ clips })
    .filter((x) => x.line.subtitle)
    .map(({ at, until, line }, index) => {
      const text = line.text
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
      return [
        String(index + 1),
        stamp(at, web) + ' --> ' + stamp(until, web),
        web ? text : text.replaceAll('{', '&#123;').replaceAll('}', '&#125;'),
      ].join('\n')
    })
  return body.length ? (web ? 'WEBVTT\n\n' : '') + body.join('\n\n') + '\n' : ''
}
export function vttFor(clips: Clip[]) {
  return captionFile(clips, true)
}

// MP4 mov_text is not exposed by every browser. Use a native TextTrack
// derived from this exact review, never from an in-progress edit.
export function useCaptionFile(clips: Clip[] | undefined, web: boolean) {
  const file = useMemo(() => {
    const text = clips && captionFile(clips, web)
    return text
      ? new Blob([text], { type: web ? 'text/vtt' : 'application/x-subrip' })
      : undefined
  }, [clips, web])
  return useObjectUrl(file)
}
