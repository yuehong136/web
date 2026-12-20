import { useId, useState } from 'react'
import { AudioLines, Unlink, Volume2 } from 'lucide-react'
import type { Cue } from '@/api/creative-script'
import type { Asset } from '@/api/creative-document'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Slider } from '@/components/ui/slider'
import { SelectWithSearch } from '@/components/ui/select-with-search'
import { useSession } from './session'
import { Tool, useText } from './common'
import { useMedia, Waveform } from './media'
import { attachAudio } from './scene-edits'
import { secs } from './cue-strip'
import { RATE, TICK } from './dialogue-clock'

export type ChangeCue = (cue: Cue, group?: string) => void
export function SampleInput({
  name,
  samples,
  amount,
  min = 0,
  max,
  apply,
}: {
  name: string
  samples: boolean
  amount: number
  min?: number
  max: number
  apply: (n: number) => void
}) {
  const tx = useText(),
    id = useId()
  const number = (n: number) => (samples ? n : Number((n / RATE).toFixed(6)))
  const value = number(amount)
  return (
    <Label className="cs-sample" htmlFor={id}>
      <span>{name}</span>
      <Input
        key={String(samples) + '-' + amount}
        id={id}
        type="number"
        inputMode={samples ? 'numeric' : 'decimal'}
        min={number(min)}
        max={number(max)}
        step={samples ? 1 : 'any'}
        defaultValue={value}
        title={tx('lineSamples', { n: amount })}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
          if (e.key === 'Escape') {
            e.currentTarget.value = String(value)
            e.currentTarget.blur()
            e.stopPropagation()
          }
        }}
        onBlur={(e) => {
          const raw = e.currentTarget.valueAsNumber
          e.currentTarget.value = String(value)
          if (!Number.isFinite(raw)) return
          const n = Math.round(raw * (samples ? 1 : RATE))
          if (n !== amount) apply(Math.min(max, Math.max(n, min)))
        }}
      />
    </Label>
  )
}
export function Recording({ asset, text }: { asset: Asset; text: string }) {
  const space = useSession(),
    tx = useText()
  const { url, isError } = useMedia(space, asset)
  if (isError) return <small>{tx('media_offline')}</small>
  return url ? (
    // eslint-disable-next-line jsx-a11y/media-has-caption -- Transcript is shown directly in the adjacent dialogue editor or candidate.
    <audio
      className="cs-voice-player"
      controls
      preload="metadata"
      aria-label={tx('lineListen') + ' · ' + text}
      src={url}
      onPlay={() => space.store.setState({ playing: false })}
    />
  ) : (
    <small>{tx('loading')}</small>
  )
}
export function CueAudio({
  line,
  samples,
  change,
}: {
  line: Cue
  samples: boolean
  change: ChangeCue
}) {
  const tx = useText(),
    { library } = useSession()
  const [choice, choose] = useState<string>('')
  const [picking, open] = useState(false)
  const [from, offset] = useState(0)
  const voice = line.voice
  const current = library.get(voice?.asset_id ?? '')
  const available = Array.from(library.values()).filter(
    (a) => a.properties.sound,
  )
  const chosen = library.get(choice)
  const limit = line.end - line.start
  function apply(source: Asset, start: number) {
    const next = attachAudio(line, source, start)
    if (next.voice && voice) next.voice.volume = voice.volume
    change(next)
    open(false)
  }
  return (
    <div className="cs-voice-box">
      <div className="cs-line">
        <strong>{tx('lineVoice')}</strong>
        {voice && (
          <Tool
            label={tx('lineDetach')}
            onClick={() => change({ ...line, voice: null })}
          >
            <Unlink />
          </Tool>
        )}
        <Button
          variant="outline"
          size="sm"
          aria-expanded={picking}
          onClick={() => {
            open(!picking)
            choose('')
            offset(0)
          }}
        >
          <AudioLines />
          {tx('lineAddAudio')}
        </Button>
      </div>
      {picking &&
        (!available.length ? (
          <small>{tx('lineNoAudio')}</small>
        ) : (
          <>
            <SelectWithSearch
              ariaLabel={tx('lineAttach')}
              placeholder={tx('lineAttach')}
              value={choice}
              onChange={(id) => {
                choose(id)
                offset(0)
              }}
              options={available.map((a) => ({
                label: a.name,
                value: a.id,
                description: tx('lineDuration', {
                  n: secs(a.properties.frames * TICK),
                }),
              }))}
            />
            {chosen && (
              <>
                <Recording asset={chosen} text={chosen.name} />
                <SampleInput
                  name={tx('lineAudioStart')}
                  samples={samples}
                  amount={from}
                  max={chosen.properties.frames * TICK - 1}
                  apply={offset}
                />
                <small>
                  {chosen.properties.frames * TICK - from > limit
                    ? tx('lineShort', { s: secs(limit) })
                    : tx('lineOver', {
                        n: secs(chosen.properties.frames * TICK - from),
                      })}
                </small>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => apply(chosen, from)}
                >
                  {tx('lineAudioApply')}
                </Button>
              </>
            )}
          </>
        ))}
      {voice && current && !picking && (
        <>
          <div className="cs-voice-source">
            <Waveform
              asset={current}
              from={voice.in_sample / TICK}
              frames={voice.samples / TICK}
            />
            <small>{current.name}</small>
          </div>
          <div className="cs-voice-level">
            <Volume2 />
            <Slider
              min={0}
              max={200}
              step={1}
              value={[voice.volume]}
              aria-label={tx('lineLevel')}
              aria-valuetext={voice.volume + '%'}
              onValueChange={([volume]) =>
                change({ ...line, voice: { ...voice, volume } }, 'volume')
              }
            />
            <code>{voice.volume}%</code>
          </div>
          <SampleInput
            name={tx('lineAudioStart')}
            samples={samples}
            amount={voice.in_sample}
            max={current.properties.frames * TICK - 1}
            apply={(n) => apply(current, n)}
          />
          {voice.in_sample + voice.samples <
            current.properties.frames * TICK && (
            <small>{tx('lineShort', { s: secs(voice.samples) })}</small>
          )}
        </>
      )}
    </div>
  )
}
