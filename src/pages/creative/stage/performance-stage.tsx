import {
  ArrowLeft,
  Clapperboard,
  History,
  Loader,
  Layers3,
  ListVideo,
  PanelRight,
  Plus,
  Redo2,
  Save,
  Undo2,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Problem, Tool, useText, type Label } from '@/pages/creative/common'
import { isDirty } from '@/pages/creative/desk'
import { pending } from '@/api/creative-jobs'
import {
  useSession,
  useDesk,
  useTimeline,
  useJobs,
} from '@/pages/creative/session'
import {
  appendShots,
  patchById,
  timecode,
  type Segment,
} from '@/pages/creative/timeline'
import { Poster } from '@/pages/creative/media'
import { labels } from '@/pages/creative/stage/job-progress'
import { SceneDelivery } from '@/pages/creative/stage/scene-delivery'
import { StageScreen } from '@/pages/creative/stage/stage-screen'
import {
  useStage,
  type Stage,
  type Commands,
} from '@/pages/creative/stage/use-stage'
import { emptyTake, setKeys } from '@/pages/creative/stage/curves'
import { useRef, useLayoutEffect, type RefObject } from 'react'
import { MotionStudy } from '@/pages/creative/stage/motion-study'
import './stage.css'
import './compact.css'
import { Inspector } from '@/pages/creative/stage/inspector'
import { MotionDock } from '@/pages/creative/stage/motion-dock'
import { onePerPair } from '@/pages/creative/stage/takes'
import { TakesBar } from '@/pages/creative/stage/takes-bar'

function AddShot({ compact = false }: { compact?: boolean }) {
  const tx = useText()
  const { store } = useSession()
  const committing = useDesk((s) => s.committing)
  function add() {
    store.getState().edit((doc) => {
      const frames = 96
      const edit = appendShots(doc, [
        { title: tx('pgNewShot', { n: doc.clips.length + 1 }), frames },
      ])
      const performance = setKeys(
        emptyTake(frames),
        { distance: 510, target: 96, lens: 46 },
        0,
      )
      const clips = patchById(edit.document.clips, edit.focus!, { performance })
      return { ...edit, document: { ...edit.document, clips } }
    })
  }
  return compact ? (
    <Tool label={tx('pgAdd')} disabled={committing} onClick={add}>
      <Plus />
    </Tool>
  ) : (
    <Button onClick={add} disabled={committing}>
      <Plus />
      {tx('pgNew')}
    </Button>
  )
}
function LastRun({ s }: { s: Stage }) {
  const tx = useText(),
    { data } = useJobs()
  const relevant = onePerPair(
    data?.filter(
      (j) =>
        j.clip_id &&
        s.timeline.positions.has(j.clip_id) &&
        (j.motion || j.bake),
    ) ?? [],
  )
  const job = relevant.find(pending) ?? relevant[0]
  if (!job?.clip_id) return null
  const part = s.timeline.positions.get(job.clip_id)!
  const busy = pending(job)
  const label = tx('pgInspect', {
    shot: part.shot.title,
    kind: tx(job.bake ? 'pgOutput' : 'pgProposal'),
  })
  return (
    <Button
      className="pg-prev-job"
      title={label}
      aria-label={label}
      size="sm"
      variant={busy ? 'secondary' : 'ghost'}
      onClick={() => {
        if (s.id !== job.clip_id) s.pick(part)
        s.pause()
        s.choose(job.id)
        s.visit('pgWork')
      }}
    >
      {busy ? <Loader className="animate-spin" /> : <History />}
      <span className="pg-ellip">{part.shot.title}</span>
      <span>
        {busy && job.bake
          ? job.bake.stage === 'render_frames'
            ? tx('pgFramesDone', { done: job.bake.done, n: job.bake.frames })
            : tx(labels[job.bake.stage])
          : tx(job.state)}
      </span>
    </Button>
  )
}
function Top({ s }: { s: Stage }) {
  const tx = useText()
  const { data, store } = useSession()
  const dirty = useDesk(isDirty)
  const undo = useDesk((v) => !!v.past.length && !v.committing)
  const redo = useDesk((v) => !!v.future.length && !v.committing)
  return (
    <header className="pg-top">
      <Tool label={tx('pgBack')} onClick={s.back}>
        <ArrowLeft />
      </Tool>
      <div className="pg-project">
        <strong title={data.project.title}>{data.project.title}</strong>
        <div>
          {tx('pgLab')} · {tx('vLabel', { n: data.revision.number })}
          {dirty && <span aria-label={tx('unsaved')} className="pg-dot" />}
        </div>
      </div>
      <div className="pg-rail-button">
        <Tool
          label={tx('pgShots')}
          active={s.rail}
          onClick={() => s.list(!s.rail)}
        >
          <ListVideo />
        </Tool>
      </div>
      <span className="pg-push" />
      <LastRun s={s} />
      <Tool
        label={tx('undo')}
        shortcut="⌘ Z"
        disabled={!undo}
        onClick={() => {
          s.preview(null)
          store.getState().undo()
        }}
      >
        <Undo2 />
      </Tool>
      <Tool
        label={tx('redo')}
        shortcut="⇧ ⌘ Z"
        disabled={!redo}
        onClick={() => {
          s.preview(null)
          store.getState().undo(true)
        }}
      >
        <Redo2 />
      </Tool>
      <Tool
        label={tx('pgControls')}
        active={s.panel}
        onClick={() => s.inspect(!s.panel)}
      >
        <PanelRight />
      </Tool>
      <Button
        aria-label={tx(dirty ? 'save' : 'saved')}
        size="sm"
        variant={dirty ? 'default' : 'outline'}
        disabled={!dirty}
        onClick={s.save}
      >
        <Save />
        <span>{tx(dirty ? 'save' : 'saved')}</span>
      </Button>
      {s.config?.interchange && <SceneDelivery key={data.revision.id} s={s} />}
      <Button
        disabled={!!s.audition || !!s.duo}
        aria-label={tx('pgOutput')}
        onClick={() => {
          s.choose(null)
          s.visit('pgWork')
        }}
        size="sm"
      >
        <Clapperboard />
        <span>{tx('pgOutput')}</span>
      </Button>
    </header>
  )
}
function Rail({
  s,
  root,
}: {
  s: Stage
  root: RefObject<HTMLDivElement | null>
}) {
  const tx = useText()
  const space = useSession()
  useLayoutEffect(() => {
    const list = root.current
    const current = list?.querySelector<HTMLElement>('[aria-current=true]')
    if (!list || !current) return
    if (
      current.offsetTop < list.scrollTop ||
      current.offsetTop + current.offsetHeight >
        list.scrollTop + list.clientHeight
    )
      list.scrollTo?.({ top: current.offsetTop })
  }, [s.id, s.rail, root])
  return (
    <>
      {s.rail && (
        <button
          className="pg-rail-veil"
          aria-label={tx('close')}
          onClick={() => s.list(false)}
        />
      )}
      <nav className="pg-rail" data-open={s.rail} aria-label={tx('pgShots')}>
        <header className="pg-tools">
          <strong>{tx('pgShots')}</strong>
          <code>{s.timeline.video.length}</code>
          <span className="pg-push" />
          <AddShot compact />
        </header>
        <div ref={root}>
          {s.timeline.video.map((v, i) => (
            <button
              type="button"
              className="pg-shot"
              key={v.clip.id}
              onClick={() => s.pick(v)}
              aria-current={v.clip.id === s.id}
            >
              <span className="pg-thumb">
                {v.clip.performance?.rig === s.take.rig ? (
                  <canvas data-clip={v.clip.id} aria-label={v.shot.title} />
                ) : v.asset ? (
                  <Poster space={space} asset={v.asset} />
                ) : (
                  <Layers3 />
                )}
                <b>{String(i + 1).padStart(2, '0')}</b>
                <code>{timecode(v.clip.frames).slice(3)}</code>
              </span>
              <span title={v.shot.title}>
                {v.shot.title || tx('pgName', { n: i + 1 })}
              </span>
            </button>
          ))}
        </div>
      </nav>
    </>
  )
}
function StageEditor(props: Commands & { subject: Segment }) {
  const tx = useText()
  const { store } = useSession()
  const s = useStage(props)
  const { root: rootRef } = s.layout
  const cards = useRef<HTMLDivElement>(null)
  const failure = useDesk((v) => v.failure)
  return (
    <div
      ref={rootRef}
      className="pg-studio"
      data-compact={s.layout.compact}
      data-focus={s.immersive}
      data-panel={s.panel}
    >
      <Top s={s} />
      <Problem
        reason={failure}
        dismiss={() => store.setState({ failure: null })}
      />
      <div className="pg-body">
        <Rail s={s} root={cards} />
        <div className="pg-center">
          <StageScreen s={s} cards={cards} />
          {s.notice && (
            <div className="pg-notice">
              <output>{tx(s.notice as Label)}</output>
              <Tool label={tx('close')} onClick={() => s.say(null)}>
                <X />
              </Tool>
            </div>
          )}
        </div>
        <Inspector s={s} />
      </div>
      <TakesBar s={s} />
      <MotionDock s={s} />
    </div>
  )
}
export function PerformanceStage(props: Commands) {
  const tx = useText()
  const timeline = useTimeline()
  const frame = useDesk((s) => s.frame)
  const subject = timeline.at(frame) ?? timeline.video.at(-1)
  const { store } = useSession()
  const failure = useDesk((v) => v.failure)
  if (!subject)
    return (
      <div className="pg-empty">
        <Layers3 />
        <h2>{tx('pgLab')}</h2>
        <p>{tx('pgNoShot')}</p>
        <Problem
          reason={failure}
          dismiss={() => store.setState({ failure: null })}
        />
        <AddShot />
        <MotionStudy />
        <Button variant="ghost" onClick={props.back}>
          {tx('pgBack')}
        </Button>
      </div>
    )
  return <StageEditor {...props} subject={subject} />
}
