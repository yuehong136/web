import { useEffect, useState, type RefObject } from 'react'
import { readActor, type ActorSkin } from '@/pages/creative/stage/skin'
import type { Stage } from '@/pages/creative/stage/use-stage'

type Stand = { beside: (skin?: ActorSkin) => void }
export type Figure = {
  state: 'ready' | 'loading' | 'failed'
  retry: () => void
}

/** An earlier version may have been played by another figure. Load that one as well, only while the two are compared. */
export function usePriorFigure(
  pid: string,
  s: Pick<Stage, 'take' | 'reference' | 'config'>,
  viewport: RefObject<Stand | null>,
  scene: string,
): Figure {
  const rig = s.reference?.rig
  const wanted = rig === s.take.rig ? undefined : rig
  const source = s.config?.cast.find((c) => c.rig === wanted)
  const [attempt, again] = useState(0)
  const key = [scene, wanted, source?.asset, attempt].join('.')
  const [settled, settle] = useState({ key: '', failed: false })
  useEffect(() => {
    if (!wanted || !scene) return
    const abort = new AbortController()
    const view = viewport.current
    void readActor(pid, wanted, source, abort.signal).then(
      (skin) => {
        if (abort.signal.aborted) {
          skin.destroy()
          return
        }
        view?.beside(skin)
        settle({ key, failed: false })
      },
      () => {
        if (!abort.signal.aborted) settle({ key, failed: true })
      },
    )
    return () => {
      abort.abort()
      view?.beside()
    }
  }, [pid, wanted, source, scene, key, viewport])
  const pending = !!wanted && settled.key !== key
  return {
    state: pending ? 'loading' : wanted && settled.failed ? 'failed' : 'ready',
    retry: () => again((n) => n + 1),
  }
}
