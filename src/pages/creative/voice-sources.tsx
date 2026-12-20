import type { Asset, Clip } from '@/api/creative-document'
import type { Cue } from '@/api/creative-script'
import { useText } from './common'
import { audioSamples, secs } from './dialogue-clock'
import { shotNumber } from './scene-search'
import { useSceneVersion } from './use-scene-version'

function sourceLines(clips: Clip[]) {
  const byId = new Map<string, { line: Cue; n: number }>()
  clips.forEach((clip, i) => {
    for (const line of clip.script?.lines ?? [])
      byId.set(line.id, { line, n: i + 1 })
  })
  return byId
}

export function recordingsFor(line: Cue, assets: Asset[]) {
  return assets.filter(
    (a) =>
      a.properties.sound &&
      a.origin.kind === 'voice' &&
      a.origin.source_id === line.id,
  )
}

// A stable cue ID can survive a rewrite. It is useful for discovery, but
// only the frozen revision can confirm what was actually spoken.
export function sourceOptions(
  assets: Asset[],
  clips: Clip[],
  line: Cue,
  tx: ReturnType<typeof useText>,
) {
  const lines = sourceLines(clips)
  const here = recordingsFor(line, assets)
  const options = (rows: Asset[]) =>
    rows.map((a) => {
      const cue =
        a.origin.kind === 'voice'
          ? lines.get(a.origin.source_id ?? '')
          : undefined
      const origin = cue
        ? [tx('lineThis', { n: cue.n }), cue.line.speaker || tx('lineUnknown')]
        : []
      return {
        value: a.id,
        label: a.name,
        keywords: origin,
        // A number in an asset ID or generated filename is not a shot number.
        matchQuery(query: string) {
          const n = shotNumber(query)
          return n === undefined ? undefined : cue?.n === n
        },
        description: [
          line.voice?.asset_id === a.id && tx('voiceInUse'),
          ...origin,
          tx('lineDuration', { n: secs(audioSamples(a)) }),
        ]
          .filter(Boolean)
          .join(' · '),
      }
    })
  const ids = new Set(here.map((a) => a.id))
  const other = assets.filter((a) => a.properties.sound && !ids.has(a.id))
  if (!here.length) return options(other)
  return [
    { label: tx('voiceFromHere'), options: options(here) },
    ...(other.length
      ? [{ label: tx('voiceProject'), options: options(other) }]
      : []),
  ]
}

export function RecordedLine({ asset, line }: { asset: Asset; line: Cue }) {
  const tx = useText()
  const { revision, past } = useSceneVersion(
    asset.origin.revision_id ?? '',
    !!asset.origin.revision_id,
  )
  const source =
    revision &&
    sourceLines(revision.document.clips).get(asset.origin.source_id ?? '')
  if (!source)
    return (
      <output>
        <small>{tx(past.isFetching ? 'voiceLookUp' : 'voiceUnverified')}</small>
      </output>
    )
  const same =
    source.line.text === line.text && source.line.speaker === line.speaker
  return (
    <output className="cs-recorded" data-warning={!same}>
      <small>
        {tx('voiceOriginal')} · {tx('voiceFromTrack', { n: source.n })} ·{' '}
        {source.line.speaker || tx('lineUnknown')}
      </small>
      <span>{source.line.text}</span>
      <small>{tx(same ? 'voiceMatches' : 'voiceDiff')}</small>
    </output>
  )
}
