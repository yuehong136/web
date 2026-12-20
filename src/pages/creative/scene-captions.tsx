import { useMemo } from 'react'
import type { Clip } from '@/api/creative-document'
import { dialogue, RATE } from './dialogue-clock'
import { useObjectUrl } from './media'
import { useText } from './common'

function stamp(sample: number) {
  const ms = Math.round((sample * 1000) / RATE)
  const time = new Date(ms).toISOString()
  return time.slice(11, 23)
}
// MP4 mov_text is suitable for export, but not exposed as a TextTrack by all
// browsers. Derive a local track only from the exact rendered revision.
export function vttFor(clips: Clip[]) {
  const body = dialogue({ clips })
    .filter((x) => x.line.subtitle)
    .map(({ at, until, line }) => {
      const text = line.text
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
      return [stamp(at) + ' --> ' + stamp(until), text].join('\n')
    })
  return body.length ? 'WEBVTT\n\n' + body.join('\n\n') + '\n' : ''
}
export function CaptionTrack({ clips }: { clips?: Clip[] }) {
  const tx = useText()
  const file = useMemo(() => {
    const text = clips && vttFor(clips)
    return text ? new Blob([text], { type: 'text/vtt' }) : undefined
  }, [clips])
  const url = useObjectUrl(file)
  return url ? (
    <track
      kind="captions"
      label={tx('sceneLines')}
      default
      srcLang="und"
      src={url}
    />
  ) : null
}
