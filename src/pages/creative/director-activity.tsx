import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { CornerDownRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { missionActivity, type MissionTrail } from '@/api/creative-activity'
import type { Mission } from '@/api/creative-missions'
import { getCurrentLanguage } from '@/locales/i18n'
import { Problem, useText } from './common'
import { useSession } from './session'
import { base } from './director-view'
import { useRowName } from './director-strip'
import { stateLabel } from './director-model'
import type { Director } from './use-director'
import './director-activity.css'

type Props = { m: Mission; d: Director }
type Entry = MissionTrail['events'][number]

function label(e: Entry, kind: Mission['kind']) {
  if (e.action === 'resume') return 'daTrailResume'
  if (e.action === 'restart_local') return 'daLocalAgain'
  if (e.state === 'sending') return 'daTrailSent'
  if (e.state === 'queued') return 'daTrailQueued'
  if (e.state === 'running')
    return kind === 'plan' ? 'daTrailAuto' : 'daTrailStart'
  if (e.state === 'pausing') return 'daTrailPause'
  if (e.state === 'stopping') return 'daTrailStop'
  return stateLabel(e.state)
}

function Trail({ m, d }: Props) {
  const tx = useText()
  const name = useRowName()
  const {
    pid,
    owner,
    data: {
      revision: { branch_id },
    },
  } = useSession()
  const { data, error, isFetching, refetch } = useQuery({
    queryKey: [...base(owner, pid), 'activity', branch_id, m.id, m.revision_id],
    queryFn: ({ client, queryKey, signal }) =>
      missionActivity(
        pid,
        branch_id,
        m,
        client.getQueryData<MissionTrail>(queryKey),
        signal,
      ),
    gcTime: 0,
    staleTime: Infinity,
    retry: false,
  })
  // The authoritative receipt drives refreshes. This panel never starts its own poller.
  useEffect(() => {
    if (data && !isFetching && !error && data.cursor < (m.event_seq ?? 0))
      void refetch()
  }, [data, m.event_seq, isFetching, error, refetch])
  if (error)
    return (
      <Problem reason={error}>
        <Button
          variant="ghost"
          size="sm"
          disabled={isFetching}
          onClick={() => void refetch()}
        >
          {tx('retry')}
        </Button>
      </Problem>
    )
  if (!data) return <output>{tx('daTrailLoad')}</output>
  const clock = new Intl.DateTimeFormat(getCurrentLanguage(), {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  })
  return (
    <>
      <ol aria-label={tx('daTrail')} className="da-trail">
        {data.events
          .slice()
          .reverse()
          .map((e) => {
            const row = e.target_id
              ? d.rows.find((r) => r.id === e.target_id)
              : undefined
            const at = new Date(e.at)
            return (
              <li key={e.seq}>
                <time
                  dateTime={e.at}
                  title={at.toLocaleString(getCurrentLanguage())}
                >
                  {clock.format(at)}
                </time>
                <div>
                  <span>{tx(label(e, m.kind))}</span>
                  {row ? (
                    <Button
                      variant="link"
                      size="sm"
                      title={row.name}
                      aria-current={
                        d.focused?.id === row.id ? 'true' : undefined
                      }
                      onClick={() => d.locate(row.id)}
                    >
                      <CornerDownRight aria-hidden="true" />
                      {name(row)}
                    </Button>
                  ) : (
                    m.steps.length > 0 &&
                    e.state !== 'complete' && (
                      <small>
                        {tx('daDone', {
                          done: e.completed,
                          total: m.steps.length,
                        })}
                      </small>
                    )
                  )}
                </div>
              </li>
            )
          })}
      </ol>
      {data.truncated && <small>{tx('daTrailLatest')}</small>}
    </>
  )
}

export function ExecutionTrail({ d, m }: Props) {
  const [open, setOpen] = useState(false)
  const tx = useText()
  if (!m.event_seq) return null
  return (
    <details
      className="da-disclosure"
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary>
        {tx('daTrail')} · {m.event_seq}
      </summary>
      {open && <Trail d={d} m={m} />}
    </details>
  )
}
