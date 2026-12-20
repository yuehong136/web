import { useState, useId } from 'react'
import {
  Captions,
  Check,
  ChevronDown,
  ChevronRight,
  Clock3,
  Mic2,
  Plus,
  Trash2,
  X,
} from 'lucide-react'
import type { Cue } from '@/api/creative-script'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { useText, Tool } from './common'
import { CueAudio, SampleInput, type ChangeCue } from './cue-audio'
import { jumpTo, useSelectedLine } from './cue-strip'
import { TICK, secs } from './dialogue-clock'
import {
  changeLine,
  createLine,
  gaps,
  patchScript,
  resizeCue,
} from './scene-edits'
import { ordinal } from './scene-index'
import { useDesk, useSession } from './session'
import type { SceneFocus } from './scene-viewer'
import { type Segment, timecode } from './timeline'

type Shot = { item: Segment }
const valid = (text: string) => !!text.trim() && !/[\r\n]|-->/.test(text)
function NewLine({ item, close }: { close?: () => void } & Shot) {
  const tx = useText(),
    { store } = useSession()
  const [text, write] = useState('')
  const [speaker, name] = useState('')
  const frame = useDesk((s) => Math.max(0, s.frame - item.start))
  if (!gaps(item.clip).length)
    return (
      <section>
        <small>{tx('lineNoRoom')}</small>
      </section>
    )
  const add = () => {
    if (!valid(text)) return
    const cue = createLine(item.clip, frame, text.trim(), speaker.trim())
    if (
      store
        .getState()
        .edit((doc) => ({ document: changeLine(doc, item.clip.id, cue) }))
    ) {
      jumpTo(store, item, cue)
      close?.()
    }
  }
  return (
    <section>
      <div className="cs-line">
        <strong>{tx('lineThis', { n: ordinal(item.index) })}</strong>
        <small>{tx('lineNew')}</small>
        {close && (
          <Tool label={tx('cancel')} onClick={close}>
            <X />
          </Tool>
        )}
      </div>
      <Input
        aria-label={tx('lineWho')}
        value={speaker}
        maxLength={48}
        placeholder={tx('lineWho') + ' · ' + tx('lineUnknown')}
        onChange={(e) => name(e.target.value)}
      />
      <Textarea
        aria-label={tx('lineText')}
        value={text}
        maxLength={280}
        rows={3}
        placeholder={tx('lineWrite')}
        onChange={(e) => write(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
            e.preventDefault()
            add()
          }
        }}
      />
      <small>{tx(text && !valid(text) ? 'lineValid' : 'lineHint')}</small>
      <Button size="sm" disabled={!valid(text)} onClick={add}>
        <Plus />
        {tx('lineNew')}
      </Button>
    </section>
  )
}

function Timing({
  item,
  line,
  samples,
  mode,
  change,
}: Shot & {
  line: Cue
  samples: boolean
  mode: (v: boolean) => void
  change: ChangeCue
}) {
  const tx = useText()
  const index = item.clip.script!.lines.indexOf(line)
  const lines = item.clip.script!.lines
  const [detail, toggle] = useState(false)
  function resize(edge: 'start' | 'end', time: number) {
    const next = resizeCue(item.clip, line, edge, time)
    change(next)
  }
  return (
    <div className="cs-cue-timing">
      <button
        type="button"
        className="cs-line"
        aria-expanded={detail}
        onClick={() => toggle(!detail)}
      >
        <Clock3 />
        <strong>{tx('lineMore')}</strong>
        <code>
          {tx('lineTimeRange', {
            start: secs(line.start),
            end: secs(line.end),
          })}
        </code>
        {detail ? <ChevronDown /> : <ChevronRight />}
      </button>
      {detail && (
        <>
          <div className="cs-line">
            <small>{tx('lineOffset')}</small>
            <SegmentedControl
              size="sm"
              aria-label={tx('lineTimeMode')}
              value={samples ? 'lineSample' : 'lineTime'}
              onValueChange={(v) => mode(v === 'lineSample')}
              options={(['lineTime', 'lineSample'] as const).map((value) => ({
                value,
                label: tx(value),
              }))}
            />
          </div>
          <div className="cs-cue-inputs">
            <SampleInput
              name={tx('lineIn')}
              samples={samples}
              amount={line.start}
              min={lines[index - 1]?.end ?? 0}
              max={line.end - 48}
              apply={(time) => resize('start', time)}
            />
            <SampleInput
              name={tx('lineOut')}
              samples={samples}
              amount={line.end}
              min={line.start + 48}
              max={lines[index + 1]?.start ?? item.clip.frames * TICK}
              apply={(time) => resize('end', time)}
            />
          </div>
          {samples && <small>{tx('lineTimeInfo')}</small>}
        </>
      )}
    </div>
  )
}

function EditLine({ item, line, add }: Shot & { line: Cue; add: () => void }) {
  const { store } = useSession(),
    tx = useText(),
    id = useId()
  const [samples, mode] = useState(false)
  const [invalid, set] = useState<string | null>(null)
  const change: ChangeCue = (next, group) => {
    store.setState({ sceneLine: line.id })
    store
      .getState()
      .edit(
        (doc) => ({ document: changeLine(doc, item.clip.id, next) }),
        group ? line.id + group : undefined,
      )
  }
  const remove = () =>
    store.getState().edit((doc) => ({
      document: patchScript(doc, item.clip.id, {
        lines: item.clip.script!.lines.filter((c) => c.id !== line.id),
      }),
    }))
  return (
    <section>
      <div className="cs-line">
        <strong>{tx('lineThis', { n: ordinal(item.index) })}</strong>
        <small>{tx('lineDuration', { n: secs(line.end - line.start) })}</small>
        <Tool label={tx('lineDelete')} onClick={remove}>
          <Trash2 />
        </Tool>
        <Tool
          label={tx('lineNew')}
          disabled={!gaps(item.clip).length}
          onClick={add}
        >
          <Plus />
        </Tool>
      </div>
      <Input
        aria-label={tx('lineWho')}
        placeholder={tx('lineWho') + ' · ' + tx('lineUnknown')}
        value={line.speaker}
        maxLength={48}
        onChange={(e) =>
          change({ ...line, speaker: e.target.value }, 'speaker')
        }
      />
      <Textarea
        aria-label={tx('lineText')}
        rows={2}
        maxLength={280}
        style={{ minHeight: '4.15rem', resize: 'vertical' }}
        value={invalid ?? line.text}
        aria-invalid={invalid !== null}
        onBlur={() => set(null)}
        onChange={(e) => {
          const text = e.target.value
          if (!valid(text)) {
            set(text)
            return
          }
          set(null)
          change(
            { ...line, text, voice: line.text !== text ? null : line.voice },
            'text',
          )
        }}
      />
      {invalid !== null ? (
        <small role="alert">{tx('lineValid')}</small>
      ) : (
        line.voice && <small>{tx('lineWarn')}</small>
      )}
      <div className="cs-line">
        <Label htmlFor={id} className="cs-cue-check">
          <Checkbox
            id={id}
            aria-label={tx('lineShow')}
            checked={line.subtitle}
            onCheckedChange={(subtitle) => change({ ...line, subtitle })}
          />
          <Captions />
          {tx('lineShow')}
        </Label>
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            store.setState({
              playing: false,
              scenePane: 'sceneRuns',
              sceneTask: { mode: 'voice', target: line.id },
            })
          }
        >
          <Mic2 />
          {tx('lineAI')}
        </Button>
      </div>
      <Timing
        item={item}
        line={line}
        samples={samples}
        mode={mode}
        change={change}
      />
      <CueAudio line={line} samples={samples} change={change} />
    </section>
  )
}

function Transcript({
  block,
  selected,
}: {
  block: SceneFocus['block']
  selected?: Cue
}) {
  const { store } = useSession(),
    tx = useText()
  const rows = block.items.flatMap(
    (s) => s.clip.script?.lines.map((c) => ({ s, c })) ?? [],
  )
  if (!rows.length) return null
  return (
    <section>
      <div className="cs-line">
        <strong>{tx('lineTranscript')}</strong>
        <small>
          {tx('lineSpan', { n: rows.filter((row) => row.c.voice).length })}
        </small>
      </div>
      <div className="cs-script-list">
        {rows.map(({ s, c }) => (
          <button
            type="button"
            key={c.id}
            aria-current={c.id === selected?.id ? 'true' : undefined}
            aria-label={tx('lineJump', { n: s.index + 1, text: c.text })}
            onClick={() => jumpTo(store, s, c)}
          >
            <small>
              <code>
                {timecode(s.start + Math.floor(c.start / TICK)).slice(3)}
              </code>
              <span>{c.speaker || tx('lineUnknown')}</span>
              {c.voice ? <Mic2 /> : <span>{tx('lineSilent')}</span>}
              {c.subtitle && <Check />}
            </small>
            <span>{c.text}</span>
          </button>
        ))}
      </div>
    </section>
  )
}
export function SceneLines({ item, block }: SceneFocus) {
  const tx = useText(),
    { store } = useSession()
  const line = useSelectedLine(item)
  const [writing, set] = useState('')
  const creating = writing === item.clip.id
  return (
    <div
      className="cs-seq-form"
      onFocus={(e) => {
        if (e.target.matches('input,textarea'))
          store.setState({ playing: false })
      }}
    >
      {item.clip.locked ? (
        <section>
          <p>{tx('sceneLockHint')}</p>
        </section>
      ) : !line || creating ? (
        <NewLine
          key={item.clip.id}
          item={item}
          close={line ? () => set('') : undefined}
        />
      ) : (
        <EditLine
          key={line.id}
          item={item}
          line={line}
          add={() => set(item.clip.id)}
        />
      )}
      <Transcript block={block} selected={line} />
    </div>
  )
}
