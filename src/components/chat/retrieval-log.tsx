import { lazy } from 'react'
import { useTranslation } from 'react-i18next'
import type { ResearchLog } from '@/lib/chat/parse-research-log'
import { OnDemand } from './answer-elements'

const Activity = lazy(async () => ({
  default: (await import('./research-activity')).ResearchActivity,
}))

export interface RetrievalStepData {
  status: 'loading' | 'complete' | 'interrupted'
  /** The retrieval log the answer stream carried, as plain text. */
  content: string
  /** Chunks retrieved for the answer, once they are known. */
  hits?: number
}

/** What a retrieval is looking up now, or how it ended. */
export function RetrievalTitle({
  status,
  log,
}: {
  status: RetrievalStepData['status']
  log: ResearchLog
}) {
  const { t } = useTranslation()
  if (status === 'interrupted')
    return (
      <span className="text-warning-fg">
        {t('chat.retrieving.interrupted')}
      </span>
    )
  if (status === 'loading')
    return (
      <span
        className="max-w-full text-shimmer truncate"
        title={log.latestQuery}
      >
        {log.latestQuery
          ? t('chat.research.searching', { query: log.latestQuery })
          : t('chat.retrieving.inProgress')}
      </span>
    )
  return (
    <span>
      {log.searches
        ? t('chat.research.searches', { count: log.searches })
        : t('chat.steps.retrieval')}
    </span>
  )
}

/** What a retrieval did, step by step; as it was written until that loads. */
export function RetrievalLog(props: {
  content: string
  log: ResearchLog
  running: boolean
}) {
  return (
    <OnDemand plain={<div className="run-step-content">{props.content}</div>}>
      <Activity {...props} />
    </OnDemand>
  )
}
