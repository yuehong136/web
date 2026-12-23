import { useMutation } from '@tanstack/react-query'
import { ArrowUpRight, Clapperboard, Loader } from 'lucide-react'
import { stageAPI } from '@/api/creative-stage'
import { useDesk, useSession } from '@/pages/creative/session'
import { appendShots, EditError } from '@/pages/creative/timeline'
import { Problem, useText } from '@/pages/creative/common'
import { defaultScore, studyShots } from '@/pages/creative/stage/motion-ops'

export function MotionStudy({ onAdded }: { onAdded?: () => void }) {
  const tx = useText()
  const { pid, store } = useSession()
  const busy = useDesk((d) => d.committing)
  const add = useMutation({
    mutationFn: () =>
      Promise.all(
        studyShots().map((source, i) =>
          stageAPI.movement(pid, {
            source,
            preset: defaultScore(i ? 'collect' : 'approach'),
          }),
        ),
      ),
    retry: false,
  })
  return (
    <>
      <button
        type="button"
        disabled={busy || add.isPending}
        aria-label={tx('pgStudyAdd')}
        className="pg-study"
        onClick={() => {
          const before = store.getState()
          add.mutate(undefined, {
            onSuccess: (takes) => {
              const ok = store.getState().edit((doc) => {
                if (
                  doc !== before.doc ||
                  store.getState().base.id !== before.base.id
                )
                  throw new EditError('performance_changed')
                const edit = appendShots(
                  doc,
                  takes.map((t, i) => ({
                    title: tx(i ? 'pgStudyB' : 'pgStudyA'),
                    frames: t.frames,
                  })),
                )
                const clips = edit.document.clips.map((clip, i) =>
                  i < doc.clips.length
                    ? clip
                    : { ...clip, performance: takes[i - doc.clips.length] },
                )
                return { ...edit, document: { ...edit.document, clips } }
              })
              if (ok) onAdded?.()
            },
          })
        }}
      >
        {add.isPending ? <Loader className="animate-spin" /> : <Clapperboard />}
        <span>
          <strong>{tx('pgStudy')}</strong>
          <small>{tx('pgStudyTip')}</small>
        </span>
        <ArrowUpRight />
      </button>
      <Problem reason={add.error} />
    </>
  )
}
