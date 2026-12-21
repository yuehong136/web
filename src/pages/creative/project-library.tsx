import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  ArrowRight,
  ArrowUpRight,
  Clapperboard,
  FileImage,
  FolderOpen,
  Import,
  ListVideo,
  Plus,
  Sparkles,
  X,
} from 'lucide-react'
import { useRef, useState, type DragEvent } from 'react'
import { newId } from '@/api/creative'
import type { Format, StudioCapabilities } from '@/api/creative-document'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Aspect, mediaAccept, Problem, useText } from './common'
import { launch, type Launch, type Start, type StartMode } from './launch'
import { Recent, useProjectIndex } from './recent'
import { BranchInbox } from './shared-branch'
import { shotTitles, stills } from './windward'
import { timecode } from './timeline'
import './library.css'

function Practice({ start, busy }: { start: () => void; busy: boolean }) {
  const [n, set] = useState(0)
  const tx = useText()
  return (
    <section className="cs-practice" aria-label={tx('sample')}>
      <img
        className="cs-hero"
        src={stills[n]}
        alt={tx(shotTitles[n])}
        key={n}
      />
      <div className="cs-practice-label">
        <span>
          <Clapperboard />
          {tx('sample')}
        </span>
        <code>{timecode([0, 72, 144][n])}</code>
      </div>
      <div className="cs-practice-info">
        <h2>{tx('sampleTitle')}</h2>
        <div>{tx('demoInfo')}</div>
      </div>
      <div className="cs-practice-bottom">
        <div className="cs-stills">
          {stills.map((url, i) => (
            <button
              type="button"
              aria-label={tx('chooseFrame', { n: i + 1 })}
              title={tx(shotTitles[i])}
              aria-pressed={n === i}
              key={url}
              onClick={() => set(i)}
              onPointerEnter={(e) => {
                if (e.pointerType === 'mouse') set(i)
              }}
            >
              <img alt="" src={url} loading="lazy" />
            </button>
          ))}
        </div>
        <Button size="sm" variant="outline" disabled={busy} onClick={start}>
          {tx('trySample')}
          <ArrowUpRight />
        </Button>
      </div>
    </section>
  )
}

export function ProjectLibrary({
  caps,
  owner,
  enter,
}: {
  caps: StudioCapabilities
  owner: string
  enter: (s: Start) => void
}) {
  const tx = useText()
  const [title, setTitle] = useState('')
  const [goal, setGoal] = useState('')
  const [format, setFormat] = useState<Format>('wide')
  const [files, setFiles] = useState<File[]>([])
  const [hover, setHover] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const queryClient = useQueryClient()
  const list = ['creative', owner, 'projects']
  const projects = useProjectIndex(owner)
  const creation = useMutation({
    mutationFn: (request: Launch) => launch(request, caps),
    retry: false,
    onSuccess(next) {
      void queryClient.invalidateQueries({ queryKey: list })
      enter(next)
    },
  })
  const busy = creation.isPending
  const start = (mode: StartMode) => {
    if (busy) return
    const demo = mode === 'sample'
    const fallback =
      goal.trim().split('\n')[0] || files[0]?.name || tx('emptyTitle')
    const name = demo
      ? tx('sampleTitle')
      : (title.trim() || fallback).replace(/\s+/g, ' ').slice(0, 120)
    creation.mutate({
      title: name,
      goal: demo ? '' : goal.trim(),
      mode,
      format: demo ? 'wide' : format,
      files: demo ? [] : files,
      names: shotTitles.map((t) => tx(t)),
      motif: { name: tx('sqSail'), note: tx('sqSailNote') },
      audio: tx('breakers'),
      label: demo ? tx('sampleTitle') : tx('import'),
      key: newId(),
    })
  }
  const add = (incoming: FileList | null) => {
    if (!incoming?.length || busy) return
    // File pickers and drag data stores can clear their live list before React runs the updater.
    const selection = Array.from(incoming)
    setFiles((prev) => prev.concat(selection))
  }
  const drop = (e: DragEvent) => {
    e.preventDefault()
    setHover(false)
    add(e.dataTransfer.files)
  }
  const planning = caps.planner && goal.trim().length > 0
  return (
    <div
      className="cs-library"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault()
          setHover(true)
        }
      }}
      onDragLeave={(e) => {
        if (!(
          e.relatedTarget instanceof Node &&
          e.currentTarget.contains(e.relatedTarget)
        ))
          setHover(false)
      }}
      onDrop={drop}
    >
      <div className="cs-library-body">
        <div className="cs-start">
          <section className="cs-new">
            <h2>{tx('start')}</h2>
            <Input
              value={title}
              maxLength={120}
              aria-label={tx('projectName')}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={tx('titleField')}
            />
            <div className="cs-composer">
              {caps.planner && (
                <Textarea
                  variant="chat"
                  maxLength={1800}
                  aria-label={tx('promptForPlan')}
                  value={goal}
                  onChange={(e) => setGoal(e.target.value)}
                  placeholder={tx('startBrief')}
                  rows={3}
                  onKeyDown={(e) => {
                    if (
                      e.key === 'Enter' &&
                      (e.metaKey || e.ctrlKey) &&
                      !e.nativeEvent.isComposing
                    )
                      start(planning ? 'agent' : 'cut')
                  }}
                />
              )}
              {!!files.length && (
                <div className="cs-chips">
                  {files.map((f, i) => (
                    <button
                      type="button"
                      key={i}
                      onClick={() =>
                        setFiles((all) => all.filter((_, k) => i !== k))
                      }
                      aria-label={tx('remove') + ' ' + f.name}
                    >
                      <span>{f.name}</span>
                      <X />
                    </button>
                  ))}
                </div>
              )}
              <div className="cs-composer-actions">
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={busy}
                  onClick={() => input.current?.click()}
                >
                  <Import />
                  {tx('import')}
                </Button>
                <Input
                  className="hidden"
                  type="file"
                  multiple
                  accept={mediaAccept}
                  hidden
                  ref={input}
                  onChange={(e) => {
                    add(e.target.files)
                    e.target.value = ''
                  }}
                />
                <Button
                  size="sm"
                  loading={busy}
                  onClick={() => start(planning ? 'agent' : 'cut')}
                >
                  {planning ? <Sparkles /> : <Plus />}
                  {tx(
                    planning ? 'startAgent' : files.length ? 'create' : 'plain',
                  )}
                  <ArrowRight />
                </Button>
              </div>
            </div>
            <div className="cs-start-options">
              <Aspect value={format} onChange={setFormat} />
            </div>
            <div className="cs-shortcuts">
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => start('board')}
              >
                <FileImage />
                {tx('startBoard')}
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => start('recipe')}
              >
                <ListVideo />
                {tx('arrange')}
              </Button>
            </div>
            <p aria-live="polite">
              {busy
                ? tx('starting')
                : caps.planner
                  ? tx('startHint')
                  : tx('noAuto')}
            </p>
            <Problem reason={creation.error} />
          </section>
          <Practice
            busy={busy || !caps.media || !caps.windward}
            start={() => start('sample')}
          />
        </div>
        {caps.shared_inbox && <BranchInbox owner={owner} />}
        {!caps.media && <p className="cs-muted">{tx('unavailable')}</p>}
        <h2 className="cs-recent-header">
          <FolderOpen />
          {tx('recentTitle')}
        </h2>
        <Problem reason={projects.error}>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void projects.refetch()}
          >
            {tx('retry')}
          </Button>
        </Problem>
        {projects.data?.length === 0 && (
          <div className="cs-first">
            <Import />
            {tx('noProjects')}
          </div>
        )}
        <div className="cs-recents">
          {projects.data?.map((project) => (
            <Recent key={project.id} owner={owner} project={project} />
          ))}
        </div>
      </div>
      {hover && <div className="cs-drop">{tx('dropHint')}</div>}
    </div>
  )
}
