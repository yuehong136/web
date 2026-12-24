import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { attemptReference } from '@/api/creative-checksum'
import {
  ambiguous,
  corresponding,
  type Attempt,
} from '@/pages/creative/stage/attempt'
import { newId } from '@/api/creative'
import type { Plan, Receipt } from '@/api/creative-jobs'
import type { Bake } from '@/api/creative-stage'
import type { Scenes } from '@/api/creative-exchange'
import type { Takes } from '@/api/creative-takes'
import { useRequest } from '@/pages/creative/receipts'
import { useJobs, useSession } from '@/pages/creative/session'
import type { Stage } from '@/pages/creative/stage/use-stage'

type Submission =
  | { kind: 'plan'; body: Plan }
  | { kind: 'bake'; body: Bake }
  | { kind: 'takes'; body: Takes }
  | { kind: 'package'; body: { revision_id: string; scenes: Scenes } }
export type Submit = ReturnType<typeof useSubmission>
type Destination = Pick<Stage, 'page' | 'id' | 'visit' | 'choose'> & {
  subject: Pick<Stage['subject'], 'start' | 'end'>
}
export function useSubmission(
  s: Destination,
  viewPack?: (job: Receipt) => void,
) {
  const { store } = useSession()
  const request = useRequest()
  const [quality, rate] = useState<Bake['quality']>('review')
  const [lost, reconcile] = useState<Attempt | null>(null)
  const { refetch } = useJobs()
  const pending = request.isPending || !!lost
  // One key per explicit attempt. A lost HTTP response may hide a running job.
  // Keep the key across inspector tabs without putting directions in URL or persistent state.
  const last = useRef<{ data: string; key: string } | null>(null)
  const sending = useRef(false)
  const same = (input: Submission) =>
    !pending && last.current?.data === JSON.stringify(input)
  function show(item: Receipt) {
    const state = store.getState()
    if (item.scenes) {
      if (state.base.id === item.revision_id) viewPack?.(item)
      return
    }
    if (
      item.clip_id === s.id &&
      state.base.id === item.revision_id &&
      state.frame >= s.subject.start &&
      state.frame < s.subject.end &&
      (s.page === 'pgAgent' ||
        s.page === 'pgWork' ||
        (s.page === 'pgMoves' && !!item.group))
    ) {
      s.choose(item.id)
      s.visit('pgWork')
    }
  }
  const restore = useEffectEvent((found?: Receipt) => {
    reconcile(null)
    if (found) {
      last.current = null
      request.reset()
      show(found)
    }
  })
  useEffect(() => {
    if (!lost) return
    // Bound recovery by the server queue window. Reuse in-flight GETs.
    let stopped = false
    let retry: number | undefined
    const stop = () => {
      stopped = true
      window.clearTimeout(retry)
    }
    const expiry = window.setTimeout(
      () => {
        stop()
        restore()
      },
      5 * 60 * 1000,
    )
    const check = async (delay: number) => {
      const { data } = await refetch({
        cancelRefetch: false,
        throwOnError: false,
      })
      if (stopped) return
      const found = corresponding(data, lost)
      if (found) {
        window.clearTimeout(expiry)
        restore(found)
        return
      }
      retry = window.setTimeout(
        () => void check(Math.min(delay * 2, 10000)),
        delay,
      )
    }
    void check(1800)
    return () => {
      stop()
      window.clearTimeout(expiry)
    }
  }, [lost, refetch])
  function send(input: Submission) {
    if (
      pending ||
      sending.current ||
      store.getState().base.id !== input.body.revision_id
    )
      return
    const key = same(input) ? last.current!.key : newId()
    const clip = input.kind === 'package' ? null : input.body.clip_id
    sending.current = true
    last.current = { data: JSON.stringify(input), key }
    request.mutate(
      { ...input, key },
      {
        onSuccess: (item: Receipt) => {
          last.current = null
          if (
            item.clip_id === clip &&
            item.revision_id === input.body.revision_id
          )
            show(item)
        },
        onError: (error) => {
          if (!ambiguous(error)) return
          void attemptReference(key)
            .then((digest) => {
              if (digest && last.current?.key === key && !sending.current)
                reconcile({
                  kind: input.kind,
                  revision: input.body.revision_id,
                  clip,
                  digest,
                })
            })
            .catch(() => {
              /* Keep explicit retry with the original key. */
            })
        },
        onSettled: () => {
          sending.current = false
        },
      },
    )
  }
  return {
    send,
    pending,
    recovering: !!lost,
    error: lost ? null : request.error,
    same,
    quality,
    rate,
  }
}
