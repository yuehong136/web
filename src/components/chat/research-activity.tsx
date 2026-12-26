import {
  useLayoutEffect,
  useRef,
  type ReactElement,
  type ReactNode,
} from 'react'
import {
  CircleCheck,
  Clock,
  FileText,
  ListTree,
  ScanSearch,
  Search,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useScrollableRegion } from '@/hooks/use-scrollable-region'
import type { ResearchLog, ResearchStep } from '@/lib/chat/parse-research-log'
import { cn } from '@/lib/utils'
import './research-activity.css'

const ICONS: Record<ResearchStep['kind'], ReactElement | null> = {
  search: <Search />,
  sources: <Search />,
  activity: <ScanSearch />,
  plan: <ListTree />,
  targets: <ScanSearch />,
  limit: <Clock />,
  found: <FileText />,
  check: <ScanSearch />,
  questions: <ListTree />,
  enough: <CircleCheck />,
  text: null,
}

/** The log as a flat list, in the interface language where a line is known. */
export function ResearchActivity({
  content,
  log,
  running,
}: {
  content: string
  log: ResearchLog
  running: boolean
}) {
  const { t, i18n } = useTranslation()
  const { ref, ...region } = useScrollableRegion<HTMLDivElement>(
    t('chat.steps.retrieval'),
    content,
  )
  // New steps stay in sight until the reader scrolls back.
  const atEnd = useRef(true)
  useLayoutEffect(() => {
    const list = ref.current
    if (list && running && atEnd.current) list.scrollTop = list.scrollHeight
  }, [ref, content, running])

  const duration = (milliseconds: number) =>
    new Intl.NumberFormat(i18n.resolvedLanguage ?? i18n.language, {
      style: 'unit',
      unit: milliseconds < 1000 ? 'millisecond' : 'second',
      unitDisplay: 'short',
      maximumFractionDigits: milliseconds < 1000 ? 0 : 1,
    }).format(milliseconds < 1000 ? milliseconds : milliseconds / 1000)
  const describe = (step: ResearchStep): ReactNode => {
    switch (step.kind) {
      case 'activity':
        return t(`chat.research.activity.${step.operation}`)
      case 'sources':
        return t('chat.research.sources')
      case 'plan':
        return t('chat.research.plan')
      case 'targets':
        return t('chat.research.targets', {
          count: step.count,
          round: step.round,
        })
      case 'limit':
        return t('chat.research.limit')
      case 'search':
        return t('chat.research.search', { query: step.query })
      case 'found':
        return (
          <>
            {t('chat.steps.hits', { count: step.count })}
            <span className="run-step-duration">
              {duration(step.milliseconds)}
            </span>
          </>
        )
      case 'check':
        return t('chat.research.check')
      case 'enough':
        return t('chat.research.enough', { question: step.question })
      case 'questions':
        return (
          <>
            {t('chat.research.questions')}
            <ul>
              {step.questions.map((question, index) => (
                <li key={index}>{question}</li>
              ))}
            </ul>
          </>
        )
      case 'text':
        return step.text
    }
  }
  return (
    <div
      ref={ref}
      {...region}
      className="research-activity run-step-content focus-ring"
      onScroll={({ currentTarget: list }) => {
        atEnd.current =
          list.scrollHeight - list.scrollTop - list.clientHeight < 24
      }}
    >
      <ol data-running={running || undefined}>
        {log.steps.map((step, index) => (
          <li key={index} data-kind={step.kind}>
            {ICONS[step.kind] && (
              <span aria-hidden="true" className="research-activity-icon">
                {ICONS[step.kind]}
              </span>
            )}
            <div className={cn('min-w-0', step.kind === 'found' && 'found')}>
              {describe(step)}
            </div>
          </li>
        ))}
      </ol>
    </div>
  )
}
