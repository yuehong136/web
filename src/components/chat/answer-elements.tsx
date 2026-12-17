import { lazy, Suspense, type ReactNode } from 'react'
import type { ComponentProps } from '@ant-design/x-markdown'
import { ErrorBoundary } from '@/components/ui/error-boundary'
import { MarkdownTable } from './markdown-table'

// A finished answer shows tables, dated lists, alerts and task lists as
// interactive views. Their code is not part of a page's first visit: the first
// table, list or quote requests it, and the plain element renders until then,
// as it does while the answer streams.
export const loadAnswerEnhancements = () => import('./answer-enhancements')
const load = loadAnswerEnhancements
const Table = lazy(async () => ({ default: (await load()).AnswerTable }))
const List = lazy(async () => ({ default: (await load()).AnswerListView }))
const Quote = lazy(async () => ({ default: (await load()).AnswerQuote }))

/** The plain element stands in until the views load, or if they cannot. */
export function OnDemand({
  plain = null,
  children,
}: {
  plain?: ReactNode
  children: ReactNode
}) {
  return (
    <ErrorBoundary fallback={() => plain}>
      <Suspense fallback={plain}>{children}</Suspense>
    </ErrorBoundary>
  )
}

export function AnswerTable(props: ComponentProps) {
  return (
    <OnDemand plain={<MarkdownTable {...props} />}>
      <Table {...props} />
    </OnDemand>
  )
}

export function AnswerListView(props: ComponentProps) {
  return (
    <OnDemand plain={<ul>{props.children as ReactNode}</ul>}>
      <List {...props} />
    </OnDemand>
  )
}

export function AnswerQuote(props: ComponentProps) {
  return (
    <OnDemand plain={<blockquote>{props.children as ReactNode}</blockquote>}>
      <Quote {...props} />
    </OnDemand>
  )
}
