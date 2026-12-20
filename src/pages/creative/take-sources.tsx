import { useEffect, useState, useId } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Check, ChevronLeft, ChevronRight, ImagePlus, X } from 'lucide-react'
import type { Asset } from '@/api/creative-document'
import { shoots, type ShootModel } from '@/api/creative-shoots'
import { Button } from '@/components/ui/button'
import {
  Popover,
  PopoverTrigger,
  PopoverContent,
} from '@/components/ui/popover'
import { SelectWithSearch } from '@/components/ui/select-with-search'
import { Textarea } from '@/components/ui/textarea'
import { Input } from '@/components/ui/input'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { Poster, useObjectUrl, useVisible } from './media'
import { Tool, useText } from './common'
import { useSession } from './session'
import { useSetup, useTake } from './shoot-store'
import { tc, seconds } from './take-strip'
import { FPS } from './timeline'

export function Still({ frame }: { frame: number }) {
  const { owner, pid, data } = useSession()
  const subject = useSetup((s) => s.source)
  const rid = data.revision.id
  const playing = useSetup((s) => s.playing)
  const [value, change] = useState(frame)
  useEffect(() => {
    if (playing) return
    const timer = window.setTimeout(() => change(frame), 180)
    return () => window.clearTimeout(timer)
  }, [frame, playing])
  const query = useQuery({
    queryKey: ['creative', owner, 'still', pid, rid, subject.id, value],
    queryFn: ({ signal }) => shoots.frame(pid, rid, subject.id, value, signal),
    gcTime: 4000,
    staleTime: Infinity,
    retry: false,
    refetchOnWindowFocus: false,
    enabled: !!subject.asset && !playing,
  })
  const url = useObjectUrl(query.data)
  const tx = useText()
  if (query.error) return <small>{tx('media_offline')}</small>
  return url ? <img src={url} alt={tc(value)} /> : null
}

function Option({
  asset,
  active,
  pick,
}: {
  asset: Asset
  active: boolean
  pick: () => void
}) {
  const space = useSession()
  const { ref, visible } = useVisible<HTMLButtonElement>()
  return (
    <button
      ref={ref}
      type="button"
      title={asset.name}
      aria-label={asset.name}
      aria-pressed={active}
      onClick={pick}
    >
      {visible && <Poster space={space} asset={asset} />}
      {active && <Check />}
    </button>
  )
}

function ChooseImage({
  selected,
  exclude = [],
  label,
  onPick,
  fallback,
  frame,
}: {
  selected: string | null
  exclude?: string[]
  label: string
  onPick: (id: string | null) => void
  fallback?: string
  frame?: number
}) {
  const [open, show] = useState(false)
  const [filter, set] = useState('')
  const session = useSession(),
    tx = useText()
  const images = session.data.assets.filter(
    (a) =>
      a.kind === 'image' &&
      !exclude.includes(a.id) &&
      a.name.toLocaleLowerCase().includes(filter.trim().toLocaleLowerCase()),
  )
  const asset = session.library.get(selected ?? '')
  const pick = (value: string | null) => {
    show(false)
    set('')
    onPick(value)
  }
  return (
    <Popover open={open} onOpenChange={show}>
      <PopoverTrigger
        className="cs-pick-image"
        aria-label={label}
        title={asset?.name ?? label}
      >
        {asset ? (
          <Poster space={session} asset={asset} />
        ) : frame != null ? (
          <Still frame={frame} />
        ) : (
          <ImagePlus />
        )}
        <span>{label}</span>
      </PopoverTrigger>
      <PopoverContent align="start" className="cs-take-picker">
        <Input
          aria-label={tx('takeChooseImage')}
          placeholder={tx('takeChooseImage')}
          value={filter}
          onChange={(e) => set(e.target.value)}
        />
        {fallback && (
          <Button variant="ghost" size="sm" onClick={() => pick(null)}>
            {fallback}
          </Button>
        )}
        <div>
          {images.map((a) => (
            <Option
              key={a.id}
              asset={a}
              active={a.id === selected}
              pick={() => pick(a.id)}
            />
          ))}
        </div>
        {!images.length && (
          <small>{tx(filter ? 'noMatches' : 'takeNoRefs')}</small>
        )}
      </PopoverContent>
    </Popover>
  )
}

export function References({ motion = false }: { motion?: boolean }) {
  const tx = useText(),
    draft = useTake()
  const ids = useSetup((s) => (motion ? s.motionRefs : s.editRefs))
  const start = useSetup((s) => (motion && s.first) || s.source.asset?.id)
  const update = (value: string[]) =>
    draft.setState(motion ? { motionRefs: value } : { editRefs: value })
  const reorder = (a: number, b: number) => {
    const next = ids.slice()
    next.splice(b, 0, ...next.splice(a, 1))
    update(next)
  }
  const exclude = [...(start ? [start] : []), ...ids]
  return (
    <div className="cs-ref-list">
      <div className="cs-line">
        <span>{tx('takeReferences')}</span>
        <small>{ids.length} / 3</small>
      </div>
      <div>
        {ids.map((id, i) => (
          <div key={id}>
            <ChooseImage
              selected={id}
              exclude={exclude.filter((k) => k !== id)}
              label={tx('takeReferences') + ' ' + (i + 1)}
              onPick={(value) => {
                if (value) update(ids.map((old, n) => (n === i ? value : old)))
              }}
            />
            <div>
              {i > 0 && (
                <Tool
                  label={tx('takeRefLeft')}
                  onClick={() => reorder(i, i - 1)}
                >
                  <ChevronLeft />
                </Tool>
              )}
              <Tool
                label={tx('takeRemoveRef', { n: i + 1 })}
                onClick={() => update(ids.filter((k) => k !== id))}
              >
                <X />
              </Tool>
              {i < ids.length - 1 && (
                <Tool
                  label={tx('takeRefRight')}
                  onClick={() => reorder(i, i + 1)}
                >
                  <ChevronRight />
                </Tool>
              )}
            </div>
          </div>
        ))}
        {ids.length < 3 && (
          <ChooseImage
            selected={null}
            exclude={exclude}
            label={tx('takeAddRef')}
            onPick={(value) => {
              if (value) update([...ids, value])
            }}
          />
        )}
      </div>
    </div>
  )
}

export function MotionSources({ model }: { model: ShootModel }) {
  const tx = useText(),
    draft = useTake()
  const { role, first, last, useEnd, motionRefs, range, source, resolution } =
    useSetup((s) => s)
  const id = useId()
  const labels = {
    first: 'takeOnlyStart',
    pair: 'takeFirstLast',
    references: 'takeMulti',
  } as const
  const roles = (['first', 'pair', 'references'] as const).filter((v) =>
    model.routes.includes(v),
  )
  const n = range.end - range.start
  return (
    <>
      <SegmentedControl
        size="sm"
        value={role}
        aria-label={tx('takeRole')}
        options={roles.map((value) => ({ value, label: tx(labels[value]) }))}
        onValueChange={(role) => draft.setState({ role })}
      />
      <div className="cs-movie-refs">
        <ChooseImage
          selected={first}
          label={tx(role === 'references' ? 'takeVideoFrame' : 'takeStart')}
          fallback={tx('takeChoosePlate')}
          frame={range.frame}
          exclude={role === 'references' ? motionRefs : []}
          onPick={(id) => draft.setState({ first: id })}
        />
        {role === 'pair' && (
          <>
            <ChevronRight />
            <ChooseImage
              selected={useEnd ? null : last}
              label={tx('takeFinish')}
              frame={useEnd ? range.end - 1 : undefined}
              onPick={(id) => draft.setState({ last: id, useEnd: false })}
            />
          </>
        )}
      </div>
      {role === 'pair' && source.asset?.kind === 'video' && (
        <Label className="cs-check" htmlFor={id}>
          <Checkbox
            id={id}
            checked={useEnd}
            onCheckedChange={(v) => draft.setState({ useEnd: v })}
          />
          {tx('takeEndSource')}
        </Label>
      )}
      {role === 'references' && (
        <>
          <p className="cs-muted">{tx('takeMultiHint')}</p>
          <References motion />
        </>
      )}
      <div className="cs-line">
        <span>{tx('takeMotionQuality')}</span>
        <SegmentedControl
          size="sm"
          value={resolution}
          aria-label={tx('takeMotionQuality')}
          options={(['480p', '720p'] as const).map((value) => ({
            value,
            label: value,
          }))}
          onValueChange={(resolution) => draft.setState({ resolution })}
        />
      </div>
      <p className="cs-muted">
        {tx('takeVideoTiming', {
          s: Math.max(4, Math.ceil(n / FPS)),
          d: seconds(n),
        })}
      </p>
    </>
  )
}

export function CaptionSource() {
  const tx = useText(),
    draft = useTake()
  const { data } = useSession()
  const { samples, sample, samplePatch, text, operation, source } = useSetup(
    (s) => s,
  )
  const row = samples[sample]
  const captions = data.revision.document.board.layers.filter(
    (l) => l.kind === 'text' && l.visible && !l.locked && l.opacity,
  )
  const match = captions.find((c) => c.id === text)
  const onlyText = source.layer?.kind === 'text'
  const layout = operation === 'layout'
  return (
    <>
      {layout && !onlyText && (
        <div className="cs-take-layer">
          <ChooseImage
            selected={row.picture_id ?? source.asset?.id ?? null}
            label={tx('takePicture')}
            fallback={tx('takeKeepImage')}
            onPick={(picture_id) => samplePatch({ picture_id })}
          />
          <span>
            {row.picture_id
              ? data.assets.find((a) => a.id === row.picture_id)?.name
              : tx('takeKeepImage')}
          </span>
        </div>
      )}
      {!onlyText && !!captions.length && (
        <SelectWithSearch
          variant="compact"
          ariaLabel={tx('takeCaptionLayer')}
          placeholder={tx('takeCaptionLayer')}
          allowClear
          options={captions.map((l, i) => ({
            label: l.text || tx('layerTitle') + ' ' + (i + 1),
            value: l.id,
          }))}
          value={text ?? ''}
          onChange={(id) => {
            const caption = captions.find((c) => c.id === id)?.text ?? null
            draft.setState({
              text: id || null,
              samples: samples.map((v) => ({ ...v, caption })),
            })
          }}
        />
      )}
      {!!match && (
        <Textarea
          rows={2}
          aria-label={tx('takeCaption')}
          maxLength={280}
          value={row.caption ?? ''}
          placeholder={tx('takeCaption')}
          onChange={(e) => samplePatch({ caption: e.target.value })}
        />
      )}
      <p className="cs-muted">
        {tx(layout ? 'takeEditable' : 'takeImageLayer')}
      </p>
    </>
  )
}
