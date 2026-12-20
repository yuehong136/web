import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowRight,
  ArrowUpRight,
  Clapperboard,
  FileImage,
  FolderOpen,
  Import,
  Layers,
  ListVideo,
  Plus,
  Sparkles,
  X,
} from 'lucide-react'
import { useRef, useState, type DragEvent } from 'react'
import { Link } from 'react-router-dom'
import { creative, newId } from '@/api/creative'
import type {
  Format,
  Project,
  StudioCapabilities,
} from '@/api/creative-document'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { ROUTES } from '@/constants'
import {
  Aspect,
  dateTime,
  keyOf,
  mediaAccept,
  Problem,
  useText,
} from './common'
import { launch, type Launch, type Start, type StartMode } from './launch'
import { Poster, useVisible } from './media'
import { shotTitles, stills } from './windward'
import { duration, timecode } from './timeline'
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

function Recent({ owner, project }: { owner: string; project: Project }) {
  const { ref, visible } = useVisible<HTMLAnchorElement>()
  const tx = useText()
  const pid = project.id
  const { data } = useQuery({
    queryKey: keyOf(owner, pid),
    queryFn: ({ signal }) => creative.open(pid, undefined, signal),
    enabled: visible,
    refetchOnWindowFocus: false,
    retry: false,
    staleTime: 30000,
    gcTime: 45000,
  })
  const doc = data?.revision.document
  const start = doc?.clips.find((c) => c.take_id)
  const cover = doc?.shots
    .find((s) => s.id === start?.shot_id)
    ?.takes.find((t) => t.id === start?.take_id)?.asset_id
  const asset =
    data?.assets.find((a) => a.id === cover) ??
    data?.assets.find((a) => a.kind !== 'audio') ??
    data?.assets[0]
  return (
    <Link className="cs-recent" ref={ref} to={ROUTES.CREATIVE + '/' + pid}>
      <div className="cs-cover">
        {visible && asset ? (
          <Poster space={{ owner, pid }} asset={asset} />
        ) : (
          <Layers className="size-icon-lg" />
        )}
        {doc && duration(doc) > 0 && <code>{timecode(duration(doc))}</code>}
      </div>
      <strong title={project.title}>{project.title}</strong>
      <div>
        <span>{tx('ts', { time: dateTime(project.updated_at) })}</span>
        {data && <span>{tx('vLabel', { n: data.revision.number })}</span>}
      </div>
    </Link>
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
  const projects = useQuery({
    queryKey: list,
    queryFn: ({ signal }) => creative.projects(signal),
    retry: false,
  })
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
      audio: tx('breakers'),
      label: demo ? tx('sampleTitle') : tx('import'),
      key: newId(),
    })
  }
  const add = (incoming: FileList | null) => {
    if (incoming && !busy) setFiles((prev) => prev.concat(Array.from(incoming)))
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
          <Practice busy={busy || !caps.media} start={() => start('sample')} />
        </div>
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
