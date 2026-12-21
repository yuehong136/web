import { ArrowRight, Clapperboard, LoaderCircle, MoveRight } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { director } from '@/api/creative-director'
import { working, type Mission } from '@/api/creative-missions'
import { Button } from '@/components/ui/button'
import { useText, Problem } from './common'
import { base } from './director-view'
import { useSession } from './session'
import { sceneHandoffs, fillRange } from './sequence-model'
import { useAtlas } from './sequence-scope'
import { stateLabel } from './director-model'
import type { Director } from './use-director'

type Props = { d: Director; m: Mission }
function Trial({ d, m }: { d: Director; m: Mission }) {
  const tx = useText()
  const { owner, pid } = useSession()
  const id = m.trial_id!
  const query = useQuery({
    queryKey: [...base(owner, pid), 'detail', id],
    queryFn: ({ signal }) => director.detail(pid, id, signal),
    retry: false,
    gcTime: 0,
    refetchInterval: (q) =>
      q.state.data && working(q.state.data.mission) ? 1400 : false,
  })
  const job = query.data?.mission
  const live = job && working(job)
  const count = job?.steps.filter((s) => s.state === 'complete').length
  if (
    job &&
    (job.parent_id !== m.id ||
      job.kind !== 'batch' ||
      job.revision_id !== m.revision_id ||
      job.budget.calls)
  )
    return <Problem reason="plan_changed" />
  return (
    <div className="sq-trial da-section">
      <div className="da-line">
        {live ? (
          <LoaderCircle className="motion-safe:animate-spin" />
        ) : (
          <Clapperboard />
        )}
        <strong>{tx('sqTrialPlanned')}</strong>
      </div>
      {job && (
        <small aria-live="polite">
          {tx(stateLabel(job.state))} ·{' '}
          {tx('daDone', { done: count ?? 0, total: job.steps.length })}
        </small>
      )}
      <Problem reason={query.error} />
      <Button onClick={() => d.show(id)} disabled={d.write.isPending}>
        {tx('sqTry')}
        <ArrowRight />
      </Button>
    </div>
  )
}

function Continue({ d, m }: { d: Director; m: Mission }) {
  const tx = useText()
  const { map } = useAtlas(d)
  if (!map) return null
  const at = map.items
    .filter((item) => m.scope.targets.includes(item.clip.id))
    .at(-1)
  if (!at || at.index === map.items.length - 1) return null
  const scope = fillRange(m.scope, map, at.scene, 18, at.clip.id, at.index)
  const start = map.items.find((c) => c.clip.id === scope.targets[0])
  if (!start) return null
  const final = m.proposal?.links?.at(-1)
  const carry = final
    ? tx('sqCarry', { exit: final.exit, match: final.match })
    : ''
  return (
    <Button
      size="sm"
      variant="outline"
      title={tx('sqContinueInfo')}
      disabled={d.write.isPending}
      onClick={() => {
        d.follow(false)
        d.patch({
          scope: {
            ...scope,
            fields: [],
            arc: { ...scope.arc!, auto_trial: false },
          },
          goal: carry,
          focus: start.clip.id,
        })
      }}
    >
      <MoveRight />
      {tx('sqContinue', { n: start.index + 1 })}
    </Button>
  )
}
export function SequenceProposal({ d, m }: Props) {
  const tx = useText()
  if (!d.source || !m.scope.arc) return null
  const scenes = sceneHandoffs(d.source.document, m)
  return (
    <section className="da-section">
      {m.trial_id ? (
        <Trial d={d} m={m} />
      ) : (
        m.error && (
          <div className="da-warning">
            {tx('sqAutoFailed')}
            <Problem reason={m.error} />
          </div>
        )
      )}
      <h3>
        {tx('sqLink')} · {scenes.length}
      </h3>
      <div className="sq-links">
        {scenes.map(({ editable, ids, scene, title, link }) => (
          <button
            key={scene}
            type="button"
            onClick={() => d.locate(editable[0])}
            aria-current={ids.includes(d.focused?.id ?? '')}
          >
            <b>
              {tx('sqScene', { n: scene + 1 })}
              {title ? ' · ' + title : ''}
            </b>
            {link && (
              <>
                <span>
                  <i>{tx('sqEnter')}</i>
                  {link.entry}
                </span>
                <span>
                  <i>{tx('sqExit')}</i>
                  {link.exit}
                </span>
                <span>
                  <i>{tx('sqMatch')}</i>
                  {link.match}
                </span>
              </>
            )}
          </button>
        ))}
      </div>
      {!d.stale && <Continue d={d} m={m} />}
    </section>
  )
}
