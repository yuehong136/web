import { useState } from 'react'
import { pending } from '@/api/creative-jobs'
import type { Footing, TakesOrder, TakeSource } from '@/api/creative-takes'
import { Problem, useText } from '@/pages/creative/common'
import { isDirty } from '@/pages/creative/desk'
import { SaveFirst } from '@/pages/creative/receipts'
import { useDesk, useJobs, useSession } from '@/pages/creative/session'
import { Menu } from '@/pages/creative/stage/fields'
import { footing } from '@/pages/creative/stage/takes'
import type { Stage } from '@/pages/creative/stage/use-stage'
import type { Submit } from '@/pages/creative/stage/use-submission'

export type Order = ReturnType<typeof useOrder>
// What both ways of ordering a pair share: the shot, the footsteps and the Skill.
export function useOrder(s: Stage) {
  const { data } = useSession()
  const recent = useJobs()
  const dirty = useDesk(isDirty)
  const [feet, stand] = useState<Footing>(() => footing(s.current))
  const [from, draw] = useState<TakeSource>('sequence')
  const [method, assign] = useState('')
  const methods =
    s.config?.choices.filter((c) => c.rigs.includes(s.current.rig)) ?? []
  const skill = method
    ? methods.find((c) => c.pin.version_id === method)
    : methods[0]
  const kept = !!s.current.contacts?.floor
  const steps: Footing = kept ? feet : 'new'
  const busy = !!recent.data?.some((j) => j.kind === 'plan' && pending(j))
  const open =
    !s.locked &&
    s.saved &&
    !dirty &&
    !busy &&
    !recent.isPending &&
    !recent.isError
  return {
    from,
    kept,
    steps,
    stand,
    busy,
    methods,
    skill,
    assign,
    error: recent.error,
    source(next: TakeSource) {
      draw(next)
      // Authored steps have another rhythm than the walking model.
      stand(next === 'locomotion' ? 'new' : footing(s.current))
    },
    place(intent: TakeSource): TakesOrder | null {
      if (!open || !skill || !s.source) return null
      return {
        revision_id: data.revision.id,
        clip_id: s.id,
        asset: s.source.asset,
        pin: skill.pin,
        source: s.current,
        intent,
        feet: steps,
      }
    },
  }
}

export function BodyFields({
  order,
  intent,
  sampled,
}: {
  order: Order
  intent: TakeSource
  sampled: boolean
}) {
  const tx = useText()
  return (
    <>
      {sampled && (
        <>
          <span>{tx('pgTakeSource')}</span>
          <Menu
            label={tx('pgTakeSource')}
            value={intent}
            items={['sequence', 'locomotion'] as const}
            format={(k) =>
              tx(k === 'sequence' ? 'pgTakePreset' : 'pgTakeKimodo')
            }
            onChange={order.source}
          />
        </>
      )}
      <span>{tx('pgTakeFeet')}</span>
      <Menu
        label={tx('pgTakeFeet')}
        value={order.steps}
        items={order.kept ? (['source', 'new'] as const) : (['new'] as const)}
        format={(k) =>
          tx(k === 'source' ? 'pgTakeFeetSource' : 'pgTakeFeetNew')
        }
        onChange={order.stand}
      />
    </>
  )
}

export function SkillField({ order }: { order: Order }) {
  const tx = useText()
  const { methods, skill } = order
  if (methods.length < 2) return null
  return (
    <>
      <span>{tx('pgUserStep')}</span>
      <Menu
        label={tx('pgUserStep')}
        value={skill?.pin.version_id ?? ''}
        items={methods.map((c) => c.pin.version_id)}
        format={(id) =>
          methods.find((c) => c.pin.version_id === id)?.name ?? ''
        }
        onChange={order.assign}
      />
    </>
  )
}

export function OrderState({
  s,
  order,
  submit,
}: {
  s: Stage
  order: Order
  submit: Submit
}) {
  const tx = useText()
  return (
    <>
      {!order.skill && <Problem reason="performance_skill_changed" />}
      <SaveFirst save={s.save} />
      {order.busy && <output>{tx('job_busy')}</output>}
      <Problem reason={order.error ?? submit.error} />
    </>
  )
}
