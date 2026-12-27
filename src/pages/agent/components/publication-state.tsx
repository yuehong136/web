import { useTranslation } from 'react-i18next'
import { Rocket } from 'lucide-react'
import {
  cn,
  formatTimestampCompact,
  formatTimestampDetailed,
} from '@/lib/utils'
import type { AgentFlow } from '@/types/agent'
import { useAgentDraft } from '../draft'
import { VersionTrigger } from '../version-dialog/entry'

export type Published = Pick<
  AgentFlow,
  'release' | 'last_publish_time' | 'release_time'
>

/** Where the canvas stands against what was last published. */
function usePublication({
  release,
  last_publish_time,
  release_time,
}: Published) {
  const dirty = useAgentDraft(({ phase, unchanged }) =>
    phase === 'saving' ? !unchanged : phase !== 'saved',
  )
  const at = last_publish_time || release_time || undefined
  const state =
    !release && !at ? 'never' : release && !dirty ? 'live' : 'changed'
  return { at, state } as const
}

/** In words, beside the state of the draft. */
export function PublicationState({ flow }: { flow: Published }) {
  const { t } = useTranslation()
  const { at, state } = usePublication(flow)
  return (
    <span
      data-publication={state}
      className="min-w-0 truncate"
      title={
        at
          ? t('agent.delivery.version.lastPublished', {
              time: formatTimestampDetailed(at),
            })
          : undefined
      }
    >
      {state === 'live' && at
        ? t('agent.publication.liveAt', { time: formatTimestampCompact(at) })
        : t(`agent.publication.${state}`)}
    </span>
  )
}

/** For the eye; the button it stands on says it in its name. */
export function ProblemCount({
  count,
  className,
}: {
  count: number
  className?: string
}) {
  return (
    <span
      aria-hidden
      className={cn(
        'min-w-5 rounded-full bg-warning-soft px-1 text-center text-xs leading-5 font-semibold text-warning-fg tabular-nums',
        className,
      )}
    >
      {count}
    </span>
  )
}

/** The main action of the editor, which says whether it is needed. */
export function PublishButton({
  flow,
  problems,
  onOpen,
}: {
  flow: Published
  problems: number
  onOpen: () => void
}) {
  const { t } = useTranslation()
  const { state } = usePublication(flow)
  const label = t(`agent.publication.action.${state}`)
  return (
    <VersionTrigger
      variant={state === 'live' ? 'outline' : 'default'}
      aria-label={
        problems
          ? t('agent.publication.withProblems', { label, count: problems })
          : undefined
      }
      title={
        problems ? t('agent.publication.problems', { count: problems }) : ''
      }
      onOpen={onOpen}
    >
      {/* The header's stylesheet picks one of them where room is short. */}
      <Rocket aria-hidden className="publish-icon" />
      <span className="publish-label">{label}</span>
      {problems > 0 && <ProblemCount count={problems} />}
    </VersionTrigger>
  )
}
