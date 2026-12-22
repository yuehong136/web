import { useRef } from 'react'
import { newId } from '@/api/creative'
import type { Plan, Receipt } from '@/api/creative-jobs'
import type { Bake } from '@/api/creative-stage'
import { useRequest } from '@/pages/creative/receipts'
import { useSession } from '@/pages/creative/session'
import type { Stage } from '@/pages/creative/stage/use-stage'

type Submission = { kind: 'plan'; body: Plan } | { kind: 'bake'; body: Bake }
export type Submit = ReturnType<typeof useSubmission>
export function useSubmission(s: Stage) {
  const { store } = useSession()
  const request = useRequest()
  // One key per explicit attempt. A lost HTTP response may hide a running job.
  // Keep the key across inspector tabs without putting directions in URL or persistent state.
  const last = useRef<{ data: string; key: string } | null>(null)
  const sending = useRef(false)
  const same = (input: Submission) =>
    last.current?.data === JSON.stringify(input)
  function send(input: Submission) {
    if (sending.current || store.getState().base.id !== input.body.revision_id)
      return
    const key = same(input) ? last.current!.key : newId()
    sending.current = true
    last.current = { data: JSON.stringify(input), key }
    request.mutate(
      { ...input, key },
      {
        onSuccess: (item: Receipt) => {
          last.current = null
          if (
            item.clip_id === input.body.clip_id &&
            item.revision_id === input.body.revision_id &&
            store.getState().base.id === item.revision_id &&
            store.getState().frame >= s.subject.start &&
            store.getState().frame < s.subject.end
          ) {
            s.choose(item.id)
            s.visit('pgWork')
          }
        },
        onSettled: () => {
          sending.current = false
        },
      },
    )
  }
  return { send, pending: request.isPending, error: request.error, same }
}
