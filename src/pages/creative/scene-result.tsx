import { useState, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Check, Download, FilePenLine, Play, Replace, X } from 'lucide-react'
import {
  sceneRuns,
  type SceneRun,
  type Suggestion,
  type Unit,
} from '@/api/creative-runs'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import { Problem, Tool, useText } from './common'
import { useDesk, useSession } from './session'
import { useObjectUrl, Waveform } from './media'
import { audioSamples, TICK } from './dialogue-clock'
import { money } from './direction'
import { applySuggestion, acceptVoice } from './scene-edits'
import { Recording } from './cue-audio'
import { secs } from './cue-strip'
import type { Tree } from './scene-tree'
import type { Target } from './scene-work'
import { CaptionTrack } from './scene-captions'
import { ordinal } from './scene-index'

function SceneVideo({
  run,
  unit,
  close,
  target,
  name,
}: {
  run: SceneRun
  unit: Unit
  close: () => void
  name: string
  target?: Target
}) {
  const clips = useMemo(
    () => target?.block.items.map((item) => item.clip),
    [target],
  )
  const { owner, pid } = useSession(),
    tx = useText()
  const query = useQuery({
    queryKey: ['creative', owner, pid, 'scene-preview', run.id, unit.target_id],
    queryFn: ({ signal }) =>
      sceneRuns.content(pid, run.id, unit.target_id, signal),
    gcTime: 0,
    retry: false,
    staleTime: Infinity,
  })
  const url = useObjectUrl(query.data)
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      <DialogContent size="2xl" modal>
        <DialogHeader>
          <DialogTitle>{name}</DialogTitle>
        </DialogHeader>
        <DialogBody className="cs-run-preview">
          {url ? (
            // eslint-disable-next-line jsx-a11y/media-has-caption -- CaptionTrack inserts the local WebVTT track for this exact scene revision.
            <video
              aria-label={name}
              src={url}
              controls
              playsInline
              preload="metadata"
            >
              <CaptionTrack clips={clips} />
            </video>
          ) : query.error ? (
            <Problem reason={query.error}>
              <Button
                size="sm"
                variant="outline"
                onClick={() => void query.refetch()}
              >
                {tx('retry')}
              </Button>
            </Problem>
          ) : (
            <output>{tx('loadingMedia')}</output>
          )}
          <small>
            {tx('lineDuration', { n: secs(unit.samples) })} ·{' '}
            {tx(unit.cached ? 'runCache' : 'runFreshRender')}
          </small>
        </DialogBody>
        <DialogFooter>
          {url && (
            <Button asChild variant="outline">
              <a
                href={url}
                download={`Cairvo-${run.id.slice(0, 8)}-${unit.target_id.slice(0, 8)}.mp4`}
              >
                <Download />
                {tx('download')}
              </a>
            </Button>
          )}
          <Button onClick={close}>{tx('close')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function SuggestionRow({
  idea,
  tree,
  current,
}: {
  idea: Suggestion
  tree: Tree
  current: boolean
}) {
  const tx = useText(),
    { store } = useSession()
  const source = tree.locate
    .get(idea.clip_id)
    ?.items.find((i) => i.clip.id === idea.clip_id)
  const clip = useDesk((s) => s.doc.clips.find((c) => c.id === idea.clip_id))
  const initial = source?.clip.script?.lines.find((c) => c.id === idea.cue_id)
  const applied = clip?.script?.lines.find(
    (c) => c.id === idea.cue_id || (!idea.cue_id && c.text === idea.text),
  )
  const [text, write] = useState(idea.text)
  const [editing, show] = useState(false)
  const used =
    current &&
    (idea.cue_id
      ? applied?.text === text
      : clip?.script?.lines.some((c) => c.text === text))
  const canUse = !!(
    current &&
    clip &&
    !clip.locked &&
    source?.clip.frames === clip.frames &&
    (idea.cue_id
      ? initial &&
        applied &&
        JSON.stringify(initial) === JSON.stringify(applied)
      : !clip.script?.lines.length)
  )
  const valid = !!text.trim() && !/[\r\n]|-->/.test(text)
  function apply() {
    if (!canUse || !valid || !source) return
    const s = store.getState()
    const next = { ...idea, text: text.trim() }
    if (
      s.edit((doc) => ({
        document: applySuggestion(doc, s.base.document, next),
        focus: idea.clip_id,
        frame: source.start + Math.floor((initial?.start ?? 0) / TICK),
      }))
    ) {
      write(next.text)
      show(false)
    }
  }
  return (
    <div className="cs-run-diff">
      <div className="cs-line">
        <strong>
          {tx('runGenerated')}
          {source && ' · ' + tx('lineThis', { n: ordinal(source.index) })}
        </strong>
        {canUse && !used && (
          <Tool
            label={tx(editing ? 'cancel' : 'runReviewEdit')}
            onClick={() => {
              write(idea.text)
              show(!editing)
            }}
          >
            {editing ? <X /> : <FilePenLine />}
          </Tool>
        )}
      </div>
      {initial && (
        <small>
          {tx('runBefore')} · {initial.text}
        </small>
      )}
      {editing ? (
        <Textarea
          aria-label={tx('runGenerated')}
          maxLength={120}
          value={text}
          aria-invalid={!valid}
          onChange={(e) => write(e.target.value)}
        />
      ) : (
        <span>{text}</span>
      )}
      {canUse && initial?.voice && <small>{tx('runLineOld')}</small>}
      {used ? (
        <small>{tx('runUsed')}</small>
      ) : canUse ? (
        <Button variant="outline" size="sm" disabled={!valid} onClick={apply}>
          <Check />
          {tx(idea.cue_id ? 'runApply' : 'runNewLine')}
        </Button>
      ) : (
        current && <small>{tx('runStale')}</small>
      )}
    </div>
  )
}

function VoiceResult({
  run,
  unit,
  target,
  current,
}: {
  run: SceneRun
  unit: Unit
  target?: Target
  current: boolean
}) {
  const tx = useText(),
    { store, library } = useSession()
  const voice = library.get(unit.asset_id ?? '')
  const clip = useDesk((s) => s.doc.clips.find((c) => c.id === unit.clip_id))
  const line = clip?.script?.lines.find((c) => c.id === unit.target_id)
  const used = current && !!line && line.voice?.asset_id === unit.asset_id
  const valid =
    current &&
    line &&
    target?.cue &&
    line.text === target.cue.text &&
    line.speaker === target.cue.speaker &&
    !clip?.locked
  if (!voice) return <small>{tx('runNoMedia')}</small>
  const apply = () => {
    if (!valid || !line || !target) return
    const s = store.getState()
    s.edit((doc) => ({
      document: acceptVoice(
        doc,
        s.base.document,
        unit.clip_id,
        unit.target_id,
        voice,
      ),
      focus: unit.clip_id,
      frame: target.shot.start + Math.floor(line.start / TICK),
    }))
    store.setState({ sceneLine: unit.target_id })
  }
  const samples = audioSamples(voice)
  return (
    <div className="cs-run-voice">
      <small>
        {tx('runSpeakLabel')} · {run.selection.voice} ·{' '}
        {tx('lineDuration', { n: secs(samples) })}
      </small>
      <Waveform asset={voice} />
      <Recording asset={voice} text={target?.cue?.text ?? voice.name} />
      {valid && line && samples > line.end - line.start && (
        <small>{tx('lineShort', { s: secs(line.end - line.start) })}</small>
      )}
      {used ? (
        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            if (target && line) {
              store
                .getState()
                .move(
                  target.shot.start + Math.floor(line.start / TICK),
                  target.shot.clip.id,
                )
              store.setState({ scenePane: 'sceneLines', sceneLine: line.id })
            }
          }}
        >
          <Check />
          {tx('runReviewVoice')}
        </Button>
      ) : valid ? (
        <Button variant="outline" size="sm" onClick={apply}>
          <Replace />
          {tx(line?.voice ? 'runReplace' : 'runTake')}
        </Button>
      ) : (
        current && <small>{tx('runStale')}</small>
      )}
    </div>
  )
}

type Props = {
  run: SceneRun
  unit: Unit
  tree: Tree
  current: boolean
  target?: Target
}
export function StepResult({ run, unit, tree, current, target }: Props) {
  const tx = useText(),
    { store } = useSession()
  const [open, show] = useState(false)
  if (unit.state === 'uncertain') return <p>{tx('runWarn')}</p>
  if (unit.state !== 'ready')
    return unit.error ? <Problem reason={unit.error} /> : null
  if (run.selection.mode === 'preview')
    return (
      <>
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            store.setState({ playing: false })
            show(true)
          }}
        >
          <Play />
          {tx('runPreviewNow')}
        </Button>
        {open && (
          <SceneVideo
            target={target}
            name={target?.block.scene?.title ?? tx('runPreviewName')}
            run={run}
            unit={unit}
            close={() => show(false)}
          />
        )}
      </>
    )
  if (run.selection.mode === 'voice')
    return (
      <VoiceResult current={current} target={target} run={run} unit={unit} />
    )
  const notes = unit.notes
  if (!notes) return null
  return (
    <div className="cs-run-advice">
      <p>{notes.summary}</p>
      {!!notes.attention.length && (
        <ul>
          {notes.attention.map((text, i) => (
            <li key={i}>{text}</li>
          ))}
        </ul>
      )}
      {notes.suggestions.map((idea) => (
        <SuggestionRow
          key={idea.clip_id + '-' + idea.cue_id}
          tree={tree}
          current={current}
          idea={idea}
        />
      ))}
      {unit.tokens != null && (
        <small>
          {tx('runStats', {
            n: unit.tokens,
            value:
              unit.cost_usd == null
                ? tx('runUnpriced')
                : money('USD', Math.round(unit.cost_usd * 1e6))!,
          })}
        </small>
      )}
    </div>
  )
}
