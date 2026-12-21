import { useId, useState } from 'react'
import { ArrowLeft, ArrowRight, Copy, Lock, Trash2, Unlock } from 'lucide-react'
import { newId } from '@/api/creative'
import type { Clip, Cut, Shot, Sound } from '@/api/creative-document'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Button } from '@/components/ui/button'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { Tool, useText } from './common'
import { useActions } from './actions'
import { useReorder } from './filmstrip'
import { Poster } from './media'
import { useDesk, useSession, useTimeline } from './session'
import {
  MAX_FRAMES,
  clamp,
  patchById,
  timecode,
  type Segment,
} from './timeline'

export function Numeric({
  label,
  value,
  min = 0,
  max = MAX_FRAMES,
  change,
  disabled,
}: {
  label: string
  value: number
  min?: number
  max?: number
  change: (n: number) => void
  disabled?: boolean
}) {
  const uid = useId()
  const [draft, set] = useState<string>()
  const commit = () => {
    if (draft?.trim() && Number.isFinite(+draft)) {
      const n = clamp(Math.round(+draft), min, max)
      if (n !== value) change(n)
    }
    set(undefined)
  }
  return (
    <Label htmlFor={uid + '-frame'}>
      <span>{label}</span>
      <Input
        id={uid + '-frame'}
        inputSize="sm"
        type="number"
        value={draft ?? value}
        min={min}
        max={max}
        disabled={disabled}
        onChange={(e) => set(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.nativeEvent.isComposing)
            e.currentTarget.blur()
          if (e.key === 'Escape') set(undefined)
        }}
      />
    </Label>
  )
}

// A split initially shares its shot. Editing its direction must not retitle other cuts.
export function direct(
  doc: Cut,
  segment: Segment,
  patch: Partial<Pick<Shot, 'scene' | 'title' | 'note'>>,
): Cut {
  const { clip, shot } = segment
  if (!doc.clips.some((c) => c.id !== clip.id && c.shot_id === shot.id))
    return { ...doc, shots: patchById<Shot>(doc.shots, shot.id, patch) }
  const takes = shot.takes.map((t) => ({ ...t, id: newId() }))
  const selected = shot.takes.findIndex((t) => t.id === clip.take_id)
  const clone = { ...shot, ...patch, id: newId(), takes }
  return {
    ...doc,
    shots: [...doc.shots, clone],
    clips: patchById(doc.clips, clip.id, {
      shot_id: clone.id,
      take_id: takes[selected]?.id ?? null,
    }),
  }
}

function Direction({ segment }: { segment: Segment }) {
  const { shot, clip } = segment
  const tx = useText()
  const { store } = useSession()
  const uid = useId()
  const [draft, name] = useState<string>()
  const edit = (key: 'title' | 'scene' | 'note', value: string) => {
    store
      .getState()
      .edit(
        (doc) => ({ document: direct(doc, segment, { [key]: value }) }),
        clip.id + key,
      )
  }
  return (
    <div className="cs-form">
      <Label htmlFor={uid + '-title'}>
        {tx('clipName')}
        <Input
          id={uid + '-title'}
          inputSize="sm"
          disabled={clip.locked}
          maxLength={120}
          value={draft ?? shot.title}
          onChange={(e) => name(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing)
              e.currentTarget.blur()
          }}
          onBlur={() => {
            if (draft?.trim() && draft !== shot.title)
              edit('title', draft.trim())
            name(undefined)
          }}
        />
      </Label>
      <Label htmlFor={uid + '-scene'}>
        {tx('scene')}
        <Input
          id={uid + '-scene'}
          inputSize="sm"
          disabled={clip.locked}
          maxLength={64}
          value={shot.scene}
          onChange={(e) => edit('scene', e.target.value)}
        />
      </Label>
      <Label htmlFor={uid + '-note'}>
        {tx('notes')}
        <Textarea
          id={uid + '-note'}
          rows={3}
          placeholder={tx('describe')}
          disabled={clip.locked}
          maxLength={1000}
          value={shot.note}
          onChange={(e) => edit('note', e.target.value)}
        />
      </Label>
    </div>
  )
}

export function Inspector() {
  const space = useSession()
  const { store, library } = space
  const tx = useText()
  const doc = useDesk((s) => s.doc)
  const view = useDesk((s) => s.view)
  const focus = useDesk((s) => s.focus)
  const clock = useTimeline()
  const segment = clock.positions.get(focus)
  const audio = doc.audio.find((a) => a.id === focus)
  const item = segment?.clip ?? audio
  const actions = useActions()
  const move = useReorder()
  if (!item) return <p className="cs-muted">{tx('clipEmpty')}</p>
  const { locked } = item
  const asset =
    segment?.asset ?? (audio ? library.get(audio.asset_id) : undefined)
  const timed = asset && asset.kind !== 'image'
  const limit = timed ? asset.properties.frames : MAX_FRAMES
  const set = (patch: Partial<Clip> | Partial<Sound>) =>
    store.getState().edit((current) => ({
      document: audio
        ? { ...current, audio: patchById<Sound>(current.audio, item.id, patch) }
        : { ...current, clips: patchById<Clip>(current.clips, item.id, patch) },
      frame: audio && 'start' in patch ? patch.start : undefined,
    }))
  return (
    <div className="cs-form" key={focus}>
      <div className="cs-line">
        <code>{timecode(segment?.start ?? audio?.start ?? 0)}</code>
        <Tool
          label={tx(locked ? 'unlock' : 'lock')}
          active={locked}
          disabled={!!space.sharedBranch}
          onClick={() => actions.lock(item.id)}
        >
          {locked ? <Lock /> : <Unlock />}
        </Tool>
        <Tool
          label={tx('duplicate')}
          disabled={locked}
          onClick={() => actions.duplicate(item)}
        >
          <Copy />
        </Tool>
        <Tool
          label={tx('remove')}
          disabled={locked}
          onClick={() => actions.remove(item.id)}
        >
          <Trash2 />
        </Tool>
      </div>
      {segment && <Direction segment={segment} />}
      {audio && (
        <>
          <strong>{asset?.name}</strong>
          <SegmentedControl
            size="sm"
            aria-label={tx('track')}
            value={audio.track}
            onValueChange={(track) => set({ track })}
            options={(['a1', 'a2'] as const).map((value) => ({
              value,
              label: tx(value),
              disabled: locked,
            }))}
          />
        </>
      )}
      <div className="cs-fields">
        <Numeric
          label={tx('length') + ' / ' + tx('frame')}
          value={item.frames}
          min={1}
          max={limit - item.in_frame}
          disabled={locked}
          change={(frames) => set({ frames })}
        />
        {timed && (
          <Numeric
            label={tx('inPoint')}
            value={item.in_frame}
            max={limit - item.frames}
            disabled={locked}
            change={(in_frame) => set({ in_frame })}
          />
        )}
        {audio && (
          <>
            <Numeric
              label={tx('startPosition')}
              value={audio.start}
              max={MAX_FRAMES - audio.frames}
              disabled={locked}
              change={(start) => set({ start })}
            />
            <Numeric
              label={tx('gain') + ' %'}
              value={audio.volume}
              max={100}
              disabled={locked}
              change={(volume) => set({ volume })}
            />
          </>
        )}
      </div>
      {segment && (
        <>
          <SegmentedControl
            size="sm"
            aria-label={tx('contents')}
            value={segment.clip.fit}
            onValueChange={(fit) => set({ fit })}
            options={(['contain', 'cover'] as const).map((value) => ({
              value,
              label: tx(value),
              disabled: locked,
            }))}
          />
          <div className="cs-row">
            <Button
              size="sm"
              variant="outline"
              disabled={locked || segment.index === 0}
              onClick={() => move(focus, segment.index - 1)}
            >
              <ArrowLeft />
              {tx('moveLeft')}
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={locked || segment.index === doc.clips.length - 1}
              onClick={() => move(focus, segment.index + 1)}
            >
              {tx('moveRight')}
              <ArrowRight />
            </Button>
          </div>
          {!!segment.shot.takes.length && (
            <>
              <h3>{tx('takes')}</h3>
              <div className="cs-takes">
                {segment.shot.takes.map((t, i) => {
                  const src = library.get(t.asset_id)
                  return (
                    src && (
                      <button
                        key={t.id}
                        type="button"
                        aria-label={tx('tryTake', { n: i + 1 })}
                        disabled={
                          locked ||
                          (item === segment.clip &&
                            segment.clip.take_id === t.id)
                        }
                        aria-pressed={segment.clip.take_id === t.id}
                        onClick={() => actions.audition(src, focus)}
                      >
                        <Poster asset={src} space={space} />
                      </button>
                    )
                  )
                })}
              </div>
            </>
          )}
          {view === 'story' && (
            <Button
              variant="outline"
              onClick={() => store.getState().setView('cut')}
            >
              {tx('playHere')}
            </Button>
          )}
        </>
      )}
      <p className="cs-muted">{tx(locked ? 'lockHint' : 'editPosition')}</p>
    </div>
  )
}
