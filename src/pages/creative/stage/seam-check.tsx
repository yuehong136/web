import { useId, useMemo, useState } from 'react'
import { BetweenHorizontalStart, LockKeyhole } from 'lucide-react'
import type { Channel } from '@/api/creative-performance'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { useText } from '@/pages/creative/common'
import { display, laneName } from '@/pages/creative/stage/axes'
import { align, boundary, type Seam } from '@/pages/creative/stage/seams'
import type { Stage } from '@/pages/creative/stage/use-stage'

export function SeamCheck({ s }: { s: Stage }) {
  const { take, timeline, subject } = s
  const [open, toggle] = useState(false)
  const tx = useText()
  const sides = useMemo(
    () =>
      [
        boundary(take, timeline.video[subject.index - 1], 'in'),
        boundary(take, timeline.video[subject.index + 1], 'out'),
      ].filter((v): v is Seam => !!v),
    [subject.index, take, timeline],
  )
  if (!sides.length) return null
  const n = sides.reduce((sum, x) => sum + x.differences.length, 0)
  const label = tx(n ? 'pgSeamCount' : 'pgSeamOK', { n })
  return (
    <Popover
      open={open}
      onOpenChange={(on) => {
        if (on) s.pause()
        toggle(on)
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          className="pg-framing"
          data-warn={!!n}
          aria-label={tx('pgSeams') + ' · ' + label}
          title={label}
        >
          <BetweenHorizontalStart />
          <span>{label}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent side="top" className="w-80 max-w-[calc(100vw-2rem)]">
        <div className="pg-seam-list flex flex-col gap-3 overflow-auto text-sm">
          <strong>{tx('pgSeams')}</strong>
          <p className="text-xs text-fg-muted">
            {tx(n ? 'pgMatchHelp' : 'pgMatchOK')}
          </p>
          {sides.map((part) => (
            <SeamPart
              key={part.edge + s.id}
              s={s}
              part={part}
              close={() => toggle(false)}
            />
          ))}
          {n > 0 && (
            <p className="text-xs text-fg-muted">{tx('pgSeamScope')}</p>
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}
function SeamPart({
  s,
  part,
  close,
}: {
  s: Stage
  part: Seam
  close: () => void
}) {
  const tx = useText()
  const listId = useId()
  const [ignored, skip] = useState<Channel[]>([])
  const keys = part.available
    .map((v) => v.key)
    .filter((k) => !ignored.includes(k))
  const editable = s.editable && !s.playing
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <strong className="truncate">
          {tx(part.edge === 'in' ? 'pgFollowPrev' : 'pgLeadNext')} ·{' '}
          {part.title}
        </strong>
        <code className="shrink-0 text-xs">
          {part.differences.length
            ? tx('pgLocalFrames', { a: part.span.start, b: part.span.end - 1 })
            : tx('pgSeamOK')}
        </code>
      </div>
      {part.differences.map(({ key, from, to, blocked }) => {
        const id = listId + key
        const content = (
          <>
            <span className="flex-1">{tx(laneName(key))}</span>
            <code>
              {display(key, from)} → {display(key, to)}
            </code>
          </>
        )
        const row = 'flex min-h-7 items-center gap-2'
        return blocked ? (
          <div key={key} className={row}>
            <LockKeyhole aria-hidden className="size-4" />
            <span className="sr-only">{tx('pgSeamSkip')}</span>
            {content}
          </div>
        ) : (
          <Label key={key} htmlFor={id} className={row}>
            <Checkbox
              id={id}
              checked={!ignored.includes(key)}
              disabled={!editable}
              aria-label={tx(laneName(key))}
              onCheckedChange={(c) =>
                skip((list) =>
                  c ? list.filter((k) => k !== key) : [...list, key],
                )
              }
            />
            {content}
          </Label>
        )
      })}
      {!!part.available.length && (
        <Button
          size="sm"
          disabled={!editable || !keys.length}
          onClick={() => {
            if (!editable || !keys.length) return
            s.pause()
            if (!s.change((t) => align(t, part, keys), undefined, part.frame))
              return
            s.pair(false)
            s.mark({ id: s.id, ...part.span })
            s.track(keys[0])
            s.say('pgSeamApplied')
            close()
          }}
        >
          {tx(part.edge === 'in' ? 'pgMatchIn' : 'pgMatchOut', {
            n: keys.length,
          })}
        </Button>
      )}
    </div>
  )
}
