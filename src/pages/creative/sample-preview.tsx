import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ArrowUpRight, Clapperboard } from 'lucide-react'
import { creative } from '@/api/creative'
import type { StudioCapabilities } from '@/api/creative-document'
import { Button } from '@/components/ui/button'
import { useText } from './common'
import { stills, shotTitles } from './windward'
import { poseNames, poseLabels, type Pose } from './character'
import { useObjectUrl } from './media'
import { timecode } from './timeline'

function useCover(owner: string, pose: Pose, enabled: boolean) {
  const { data, isError } = useQuery({
    queryKey: ['creative', owner, 'character-cover', 'lan/1', pose],
    queryFn: ({ signal }) => creative.characterPoster(pose, signal),
    enabled,
    staleTime: Infinity,
    gcTime: 60000,
    retry: false,
    refetchOnWindowFocus: false,
  })
  return { url: useObjectUrl(data), isError }
}

export function SamplePreview({
  owner,
  caps,
  busy,
  start,
}: {
  owner: string
  caps: StudioCapabilities
  busy: boolean
  start: (pose?: Pose) => void
}) {
  const [ocean, setOcean] = useState(false)
  const [n, choose] = useState(0)
  const enabled = !!caps.lan && !!caps.pivots
  const covers = [
    useCover(owner, 'summon', enabled),
    useCover(owner, 'signal', enabled),
    useCover(owner, 'return', enabled),
  ]
  const available = enabled && !covers.some((c) => c.isError)
  const character = available && (!ocean || !caps.windward)
  const tx = useText()
  const src = character ? covers[n].url : stills[n]
  const ready = character ? !!src : caps.windward && caps.media
  return (
    <section
      className="cs-practice"
      aria-label={tx('sample')}
      data-character={character}
    >
      {src && (
        <img
          className="cs-hero"
          src={src}
          alt={character ? tx('lanHeroAlt') : tx(shotTitles[n])}
          key={n}
        />
      )}
      <div className="cs-practice-label">
        {available && caps.windward ? (
          <fieldset className="cs-examples" aria-label={tx('sample')}>
            {(['lanStoryboard', 'lanOcean'] as const).map((label, i) => (
              <button
                type="button"
                key={label}
                disabled={busy}
                aria-pressed={i === Number(ocean)}
                onClick={() => {
                  choose(0)
                  setOcean(!!i)
                }}
              >
                {tx(label)}
              </button>
            ))}
          </fieldset>
        ) : (
          <span>
            <Clapperboard />
            {tx('sample')}
          </span>
        )}
        <code>{character ? tx(poseLabels[n]) : timecode(n * 72)}</code>
      </div>
      <div className="cs-practice-info">
        <h2>{tx(character ? 'lanTitle' : 'sampleTitle')}</h2>
        <div>{tx(character ? 'lanDemo' : 'demoInfo')}</div>
      </div>
      <div className="cs-practice-bottom">
        <div className="cs-stills">
          {poseNames.map((p, i) => {
            const title = tx(character ? poseLabels[i] : shotTitles[i])
            const thumb = character ? covers[i].url : stills[i]
            return (
              <button
                type="button"
                aria-label={
                  character
                    ? tx('lanShowPose', { pose: title })
                    : tx('chooseFrame', { n: i + 1 })
                }
                title={title}
                aria-pressed={n === i}
                disabled={busy || !thumb}
                key={p}
                onClick={() => choose(i)}
              >
                {thumb && <img alt="" src={thumb} />}
              </button>
            )
          })}
        </div>
        <Button
          size="sm"
          variant="outline"
          disabled={busy || !ready}
          onClick={() => start(character ? poseNames[n] : undefined)}
        >
          {tx(character ? 'lanOpen' : 'trySample')} <ArrowUpRight />
        </Button>
      </div>
    </section>
  )
}
