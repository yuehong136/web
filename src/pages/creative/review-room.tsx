import { useMemo, useRef, useState, useEffect } from 'react'
import { StudioList } from './studio-list'
import {
  Captions,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Download,
  Film,
  LocateFixed,
  Mic2,
  Search,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogBody,
  DialogFooter,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { useDesk, useSession } from './session'
import { useText, Tool, Problem } from './common'
import { confirmHit, shotNumber } from './scene-search'
import { isDirty } from './desk'
import { Poster } from './media'
import { useCaptionFile } from './scene-captions'
import { RATE, TICK } from './dialogue-clock'
import { timecode, type Segment } from './timeline'
import styles from './review-room.css?inline'

type Anchor = {
  key: string
  item: Segment
  from: number
  until: number
  cue?: string
  voiced?: boolean
  speaker?: string
  title: string
}

export function reviewIndex(items: Segment[]) {
  const base = items[0]?.start ?? 0
  const shots: Anchor[] = [],
    lines: Anchor[] = []
  for (const item of items) {
    const from = (item.start - base) * TICK
    shots.push({
      key: item.clip.id,
      from,
      until: (item.end - base) * TICK,
      item,
      title: item.shot.title,
    })
    for (const line of item.clip.script?.lines ?? [])
      lines.push({
        key: line.id,
        cue: line.id,
        item,
        title: line.text,
        speaker: line.speaker,
        voiced: !!line.voice?.volume,
        from: from + line.start,
        until: from + line.end,
      })
  }
  return { shots, lines, base }
}

function AnchorRow({
  row,
  on,
  seek,
}: {
  row: Anchor
  on: boolean
  seek: (at: number) => void
}) {
  const space = useSession(),
    tx = useText()
  return (
    <button
      type="button"
      aria-current={on ? 'true' : undefined}
      onClick={() => seek(row.from)}
    >
      {!row.cue && (
        <span className="cs-review-poster">
          {row.item.asset ? (
            <Poster space={space} asset={row.item.asset} />
          ) : (
            <Clapperboard />
          )}
        </span>
      )}
      <span>
        <small>
          <code>{timecode(Math.floor(row.from / TICK))}</code>
          {tx('lineThis', { n: row.item.index + 1 })}
          {row.voiced && <Mic2 aria-label={tx('lineVoice')} />}
          {row.speaker}
        </small>
        <span>{row.title}</span>
      </span>
    </button>
  )
}
function ReviewBrowse({
  rows,
  selected,
  seek,
}: {
  rows: Anchor[]
  selected: number
  seek: (value: number) => void
}) {
  const tx = useText()
  return (
    <StudioList
      className="cs-review-scroll"
      label={tx('reviewLocate')}
      count={rows.length}
      active={selected}
      estimate={68}
      rowKey={(i) => rows[i].key}
      navigate
    >
      {(i) => <AnchorRow row={rows[i]} on={i === selected} seek={seek} />}
    </StudioList>
  )
}
function ReviewIndex({
  index,
  at,
  seek,
}: {
  index: ReturnType<typeof reviewIndex>
  at: number
  seek: (sample: number) => void
}) {
  const tx = useText()
  const [mode, select] = useState<'lines' | 'shots'>('shots')
  const [filter, search] = useState('')
  const needle = filter.trim().toLocaleLowerCase()
  const list = index[mode]
  const number = shotNumber(needle)
  const rows = useMemo(
    () =>
      number !== undefined
        ? list.filter((r) => r.item.index + 1 === number)
        : needle
          ? list.filter((r) =>
              [r.speaker, r.title, r.item.shot.title].some((t) =>
                t?.toLocaleLowerCase().includes(needle),
              ),
            )
          : list,
    [number, needle, list],
  )
  return (
    <nav className="cs-review-list" aria-label={tx('reviewLocate')}>
      {index.lines.length > 0 && (
        <SegmentedControl
          size="sm"
          fullWidth
          value={mode}
          aria-label={tx('reviewLocate')}
          onValueChange={(next) => {
            select(next)
            search('')
          }}
          options={[
            { value: 'shots', label: tx('sceneShots'), icon: <Film /> },
            { value: 'lines', label: tx('sceneLines'), icon: <Captions /> },
          ]}
        />
      )}
      {(mode === 'lines' || list.length > 1) && (
        <Input
          type="search"
          inputSize="sm"
          leftIcon={<Search />}
          aria-label={tx('reviewSearch')}
          placeholder={tx('reviewSearch')}
          value={filter}
          onKeyDown={(e) => {
            if (rows.length === 1 && confirmHit(e, needle)) seek(rows[0].from)
          }}
          onChange={(e) => search(e.target.value)}
        />
      )}
      {!rows.length ? (
        <small>{tx('reviewEmpty')}</small>
      ) : (
        <ReviewBrowse
          rows={rows}
          key={mode + needle}
          selected={rows.findIndex((r) => r.from <= at && at < r.until)}
          seek={seek}
        />
      )}
    </nav>
  )
}

type Props = {
  name: string
  source?: string
  file: string
  note?: string
  revision: string
  items?: Segment[]
  error: unknown
  retry: () => void
  close: () => void
  onEdit?: () => void
}

export function ReviewRoom({
  name,
  source,
  file,
  note,
  revision,
  items,
  error,
  retry,
  close,
  onEdit = close,
}: Props) {
  const tx = useText()
  const { store, audio, caps } = useSession()
  const current = useDesk((s) => s.base.id === revision && !isDirty(s))
  const [at, set] = useState(0)
  const [length, measure] = useState(0)
  const [failed, fail] = useState(false)
  const player = useRef<HTMLVideoElement>(null)
  const clips = useMemo(() => items?.map((s) => s.clip), [items])
  const vtt = useCaptionFile(clips, true)
  const srt = useCaptionFile(clips, false)
  const index = useMemo(() => reviewIndex(items ?? []), [items])
  // The media API reports the exclusive end on completion. Keep the final frame editable.
  const last = Math.min(length, index.shots.at(-1)?.until ?? length)
  const sample = last ? Math.min(at, last - 1) : at
  const active = index.shots.find((s) => s.from <= sample && sample < s.until)
  const frame = Math.floor(sample / TICK)
  const back = () => {
    if (!active || !current) return
    const state = store.getState()
    if (state.base.id !== revision || isDirty(state)) return
    const line = index.lines.find((c) => c.from <= sample && sample < c.until)
    onEdit()
    state.inspect(null)
    state.setView(
      caps.production && active.item.clip.script?.scene_id ? 'scenes' : 'cut',
    )
    state.move(index.base + frame, active.item.clip.id)
    if (line?.cue)
      store.setState({ scenePane: 'sceneLines', sceneLine: line.cue })
    else store.setState({ scenePane: 'sceneShots' })
  }
  const seek = (sample: number) => {
    const el = player.current
    if (!el || !length) return
    el.pause()
    el.currentTime = Math.max(0, Math.min(sample, length - 1)) / RATE
  }
  useEffect(() => {
    store.setState({ playing: false })
    audio.claim()
    const video = player.current
    return () => {
      video?.pause()
    }
  }, [store, audio, source])
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      <DialogContent size="3xl" modal className="cs-review-modal">
        <style>{styles}</style>
        <DialogHeader className="cs-review-head">
          <DialogTitle>{name}</DialogTitle>
          {note && <small>{note}</small>}
        </DialogHeader>
        <DialogBody className="cs-review-body">
          {source ? (
            <div className="cs-review-grid" data-index={!!items?.length}>
              <div className="cs-review-screen">
                {/* eslint-disable-next-line jsx-a11y/media-has-caption -- The native track is added when the frozen revision contains subtitle cues. */}
                <video
                  controls
                  playsInline
                  ref={player}
                  preload="metadata"
                  src={source}
                  aria-label={name}
                  onError={() => fail(true)}
                  onLoadedMetadata={(e) =>
                    measure(Math.round(e.currentTarget.duration * RATE))
                  }
                  onTimeUpdate={(e) =>
                    set(Math.round(e.currentTarget.currentTime * RATE))
                  }
                  onSeeked={(e) =>
                    set(Math.round(e.currentTarget.currentTime * RATE))
                  }
                  onPause={(e) =>
                    set(Math.round(e.currentTarget.currentTime * RATE))
                  }
                  onPlay={() => audio.claim()}
                >
                  {vtt && (
                    <track
                      kind="captions"
                      label={tx('sceneLines')}
                      default
                      srcLang="und"
                      src={vtt}
                    />
                  )}
                </video>
                <div className="cs-review-controls">
                  <Tool
                    label={tx('prevFrame')}
                    disabled={frame === 0}
                    onClick={() => seek((frame - 1) * TICK)}
                  >
                    <ChevronLeft />
                  </Tool>
                  <code>
                    {timecode(frame)} / {timecode(length / TICK)}
                  </code>
                  <Tool
                    label={tx('nextFrame')}
                    disabled={(frame + 1) * TICK >= last}
                    onClick={() => seek((frame + 1) * TICK)}
                  >
                    <ChevronRight />
                  </Tool>
                  {current && active && !!length && !failed && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="cs-review-return"
                      aria-label={tx('reviewBack')}
                      title={tx('reviewBack')}
                      onClick={back}
                    >
                      <LocateFixed />
                      <span>{tx('reviewBack')}</span>
                    </Button>
                  )}
                </div>
                {failed && <Problem reason="playback_failed" />}
              </div>
              {!!items?.length && (
                <ReviewIndex at={sample} seek={seek} index={index} />
              )}
            </div>
          ) : (
            !error && <output>{tx('loadingMedia')}</output>
          )}
          {!!error && (
            <Problem reason={error}>
              <Button variant="ghost" size="sm" onClick={retry}>
                {tx('retry')}
              </Button>
            </Problem>
          )}
        </DialogBody>
        <DialogFooter className="cs-review-foot">
          {source && srt && vtt && (
            <div>
              <Button asChild size="sm" variant="ghost">
                <a
                  href={srt}
                  aria-label={tx('reviewSrtAction')}
                  download={file + '.srt'}
                >
                  {tx('reviewSrt')}
                </a>
              </Button>
              <Button asChild size="sm" variant="ghost">
                <a
                  href={vtt}
                  aria-label={tx('reviewVttAction')}
                  download={file + '.vtt'}
                >
                  {tx('reviewVtt')}
                </a>
              </Button>
            </div>
          )}
          {source && (
            <Button asChild variant="outline" size="sm">
              <a
                href={source}
                aria-label={tx('reviewVideoAction')}
                download={file + '.mp4'}
              >
                <Download />
                {tx('reviewVideo')}
              </a>
            </Button>
          )}
          <Button size="sm" onClick={close}>
            {tx('close')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
