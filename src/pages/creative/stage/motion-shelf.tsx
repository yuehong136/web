import { useMemo, useState } from 'react'
import { BookmarkCheck, BookmarkPlus } from 'lucide-react'
import { newId } from '@/api/creative'
import {
  shelfSchema,
  type Movement,
  type PerformanceTake,
} from '@/api/creative-performance'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useText } from '@/pages/creative/common'
import { useSession, useDesk } from '@/pages/creative/session'
import { toMovement } from '@/pages/creative/stage/motion-ops'
import type { Stage } from '@/pages/creative/stage/use-stage'

export function useMotionShelf(s: Stage) {
  const { store, data } = useSession()
  const items = useDesk((v) => v.doc.motions)
  const shelf = items ?? []
  function persist(next: Movement[]) {
    const state = store.getState()
    if (
      s.locked ||
      state.doc.motions !== items ||
      state.base.id !== data.revision.id
    )
      return false
    if (next.length && !shelfSchema.safeParse(next).success) {
      s.say('pgShelfFull')
      return false
    }
    return state.edit((doc) => {
      const document = { ...doc }
      if (next.length) document.motions = next
      else delete document.motions
      return { document }
    })
  }
  return { shelf, persist }
}

export function MoveTitle({
  initial,
  rename = false,
  disabled,
  save,
  close,
}: {
  initial: string
  rename?: boolean
  disabled: boolean
  save: (name: string) => void
  close: () => void
}) {
  const tx = useText()
  const [title, write] = useState(() => initial.slice(0, 120))
  const name = title.trim()
  function keep() {
    if (name && !disabled) save(name)
  }
  return (
    <div className="pg-stack pg-motion-title">
      <Input
        inputSize="sm"
        value={title}
        aria-label={tx('pgMoveName')}
        maxLength={120}
        onChange={(e) => write(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return
          if (e.key === 'Enter') keep()
          if (e.key === 'Escape') close()
        }}
      />
      <div className="pg-row">
        <Button size="sm" variant="outline" onClick={close}>
          {tx('cancel')}
        </Button>
        <Button size="sm" onClick={keep} disabled={!name || disabled}>
          {tx(rename ? 'rename' : 'pgKeepMove')}
        </Button>
      </div>
    </div>
  )
}

// Keep only the new action, including its pickups and contacts. Neither the media nor
// the approved shot is replaced. In particular a local BVH file name is never the default.
export function StashCandidate({
  s,
  take: given,
  title,
}: {
  s: Stage
  take?: PerformanceTake
  title?: string
}) {
  const tx = useText()
  const { shelf, persist } = useMotionShelf(s)
  const [draft, set] = useState<PerformanceTake>()
  const [kept, record] = useState<{ take: PerformanceTake; id: string }>()
  const take = given ?? s.take
  const motion = useMemo(() => toMovement(take, '_', '0'.repeat(32)), [take])
  if (!motion || !s.review) return null
  if (kept?.take === take && shelf.some((m) => m.id === kept.id))
    return (
      <output className="pg-row pg-stashed">
        <BookmarkCheck />
        {tx('pgVariantKept')}
      </output>
    )
  const disabled = s.locked || shelf.length >= 32
  if (draft !== take)
    return (
      <Button
        size="sm"
        variant="ghost"
        className="pg-stash"
        disabled={disabled}
        onClick={() => {
          s.pause()
          set(take)
        }}
      >
        <BookmarkPlus />
        {tx('pgVariantOnly')}
      </Button>
    )
  return (
    <MoveTitle
      initial={
        title
          ? s.subject.shot.title + ' · ' + title
          : tx('pgVariantName', {
              title: s.subject.shot.title,
              n: shelf.length + 1,
            })
      }
      disabled={disabled}
      close={() => set(undefined)}
      save={(name) => {
        const id = newId()
        if (persist([{ ...motion, name, id }, ...shelf])) {
          record({ take, id })
          set(undefined)
          s.say('pgKeepDone')
        }
      }}
    />
  )
}
