import { useId, useState } from 'react'
import { AudioLines, Unlink, Volume2 } from 'lucide-react'
import type { Cue } from '@/api/creative-script'
import type { Asset } from '@/api/creative-document'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Slider } from '@/components/ui/slider'
import { SelectWithSearch } from '@/components/ui/select-with-search'
import { RecordedLine, recordingsFor, sourceOptions } from './voice-sources'
import { useDesk, useSession } from './session'
import { Tool, useText } from './common'
import { Recording } from './wave-audition'
import { attachAudio } from './scene-edits'
import { secs } from './cue-strip'
import { RATE, audioSamples } from './dialogue-clock'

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
    (a) => a.properties.sound && audioSamples(a) > 0,
  )
  const clips = useDesk((s) => s.doc.clips)
  const chosen = available.find((a) => a.id === choice)
  const takes = recordingsFor(line, available)
  const limit = line.end - line.start
  function prepare(source: Asset, start: number) {
    const next = attachAudio(line, source, start)
    if (next.voice && voice) next.voice.volume = voice.volume
    return next
  }
  function apply(source: Asset, start: number) {
    change(prepare(source, start))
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
            choose(!voice && takes.length === 1 ? takes[0].id : '')
            offset(0)
          }}
        >
          <AudioLines />
          {!voice && takes.length
            ? tx('voiceExisting', { n: takes.length })
            : tx('lineAddAudio')}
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
              searchPlaceholder={tx('voiceSearch')}
              options={sourceOptions(available, clips, line, tx)}
            />
            {chosen && (
              <>
                {chosen.origin.kind === 'voice' && (
                  <RecordedLine asset={chosen} line={line} />
                )}
                <Recording
                  asset={chosen}
                  text={chosen.name}
                  voice={prepare(chosen, from).voice ?? undefined}
                />
                <SampleInput
                  name={tx('lineAudioStart')}
                  samples={samples}
                  amount={from}
                  max={audioSamples(chosen) - 1}
                  apply={offset}
                />
                <small>
                  {audioSamples(chosen) - from > limit
                    ? tx('lineShort', { s: secs(limit) })
                    : tx('lineOver', {
                        n: secs(audioSamples(chosen) - from),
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
          <Recording asset={current} text={line.text} voice={voice} />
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
          <div className="cs-cue-inputs">
            <SampleInput
              name={tx('lineAudioStart')}
              samples={samples}
              amount={voice.in_sample}
              max={audioSamples(current) - 1}
              apply={(n) =>
                change({
                  ...line,
                  voice: {
                    ...voice,
                    in_sample: n,
                    samples: Math.min(voice.samples, audioSamples(current) - n),
                  },
                })
              }
            />
            <SampleInput
              name={tx('voiceLength')}
              samples={samples}
              amount={voice.samples}
              min={1}
              max={Math.min(limit, audioSamples(current) - voice.in_sample)}
              apply={(n) =>
                change({ ...line, voice: { ...voice, samples: n } })
              }
            />
          </div>
          {(voice.in_sample > 0 || voice.samples < audioSamples(current)) && (
            <div className="cs-voice-range">
              <small>
                {tx('voiceExcerpt', {
                  from: secs(voice.in_sample),
                  to: secs(voice.in_sample + voice.samples),
                  total: secs(audioSamples(current)),
                })}
              </small>
              {(voice.in_sample > 0 ||
                voice.samples < Math.min(limit, audioSamples(current))) && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => apply(current, 0)}
                >
                  {tx('voiceReset')}
                </Button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  )
}
