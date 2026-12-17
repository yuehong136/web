import {
  lazy,
  Suspense,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import type { ComponentProps } from '@ant-design/x-markdown'
import {
  ArrowDownUp,
  ChartColumn,
  Columns2,
  ListTree,
  List,
  Table2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { ErrorBoundary } from '@/components/ui/error-boundary'
import { useTypedTranslation } from '@/locales/use-typed-translation'
import { useResolvedAppearance, useThemeScope } from '@/themes'
import {
  classifyTable,
  datedItems,
  readSimpleTable,
  type AnswerData,
  type DataView,
} from './answer-data'
import { AnswerList } from './answer-blocks'
import { FinalAnswer } from './chat-workspace-context'
import { MarkdownTable } from './markdown-table'
import './answer-views.css'

const Chart = lazy(async () => ({
  default: (await import('./answer-chart')).AnswerChart,
}))
const icons = {
  table: Table2,
  chart: ChartColumn,
  timeline: ListTree,
  cards: Columns2,
}

function Timeline({ data }: { data: AnswerData }) {
  const { t } = useTypedTranslation('chat.aiWorkspace')
  const [reverse, setReverse] = useState(false)
  const events = data.rows.map((row, index) => ({ row, index }))
  if (reverse) events.reverse()
  return (
    <div className="answer-timeline">
      <div className="data-controls">
        <span className="text-xs text-fg-muted">
          {data.headers[0]} · {data.headers[1]}
        </span>
        <Button
          variant="ghost"
          size="sm"
          aria-pressed={reverse}
          onClick={() => setReverse(!reverse)}
          leftIcon={<ArrowDownUp aria-hidden className="size-icon-sm" />}
        >
          {t('document.reverse')}
        </Button>
      </div>
      {events.map(({ row, index }) => (
        <div className="answer-event" key={index}>
          <div className="answer-date">{row[0]}</div>
          {row.length === 2 ? (
            <div className="font-medium">{row[1]}</div>
          ) : (
            <details open={index === 0}>
              <summary>{row[1]}</summary>
              {row.slice(2).map((field, i) => (
                <div key={i} className="mt-space-xs text-sm">
                  <span className="text-fg-muted">
                    {data.headers[i + 2]} ·{' '}
                  </span>
                  {field}
                </div>
              ))}
            </details>
          )}
        </div>
      ))}
    </div>
  )
}

function Comparison({ data }: { data: AnswerData }) {
  const { t } = useTypedTranslation('chat.aiWorkspace')
  const [only, setOnly] = useState(false)
  const fields = data.headers
    .map((name, index) => ({
      name,
      index,
      vary: data.rows.some((row) => row[index] !== data.rows[0][index]),
    }))
    .filter((item) => item.index && (!only || item.vary))
  return (
    <div className="answer-compare">
      <div className="data-controls">
        <span className="text-xs text-fg-muted">
          {data.headers[0]} · {data.rows.length}
        </span>
        <Button
          size="sm"
          variant={only ? 'secondary' : 'ghost'}
          aria-pressed={only}
          onClick={() => setOnly(!only)}
        >
          {t('document.differences')}
        </Button>
      </div>
      {!fields.length && (
        <div className="py-space-base text-sm text-fg-muted">
          {t('document.same')}
        </div>
      )}
      <div className="answer-deck">
        {data.rows.map((row, i) => (
          <section className="answer-option" key={i} aria-label={row[0]}>
            <div className="answer-option-title">
              <span aria-hidden>{String(i + 1).padStart(2, '0')}</span>
              {row[0]}
            </div>
            {fields.map(({ name, index, vary }) => (
              <div key={index} className="answer-field">
                <div className="text-xs text-fg-muted">{name}</div>
                <div className={vary ? 'font-medium text-fg' : 'text-fg-muted'}>
                  {row[index]}
                </div>
              </div>
            ))}
          </section>
        ))}
      </div>
    </div>
  )
}

function Views({
  data,
  children,
  list = false,
}: {
  data: AnswerData
  children: ReactNode
  list?: boolean
}) {
  const { t } = useTypedTranslation('chat.aiWorkspace')
  const [view, setView] = useState<DataView | 'table'>(
    data.views[0] === 'chart' && data.series.length !== data.headers.length - 1
      ? 'table'
      : data.views[0],
  )
  const views = [...data.views, 'table' as const]
  return (
    <div className="answer-views">
      <SegmentedControl
        size="sm"
        className="max-w-full flex-wrap"
        aria-label={t('document.views')}
        value={view}
        onValueChange={setView}
        options={views.map((value) => {
          const original = list && value === 'table'
          const Icon = original ? List : icons[value]
          return {
            value,
            label: original ? t('document.list') : t(`document.${value}`),
            icon: <Icon aria-hidden />,
          }
        })}
      />
      {view === 'timeline' && <Timeline data={data} />}
      {view === 'cards' && <Comparison data={data} />}
      {view === 'chart' && (
        <Suspense fallback={children}>
          <Chart data={data} />
        </Suspense>
      )}
      {view === 'table' && children}
    </div>
  )
}

// This renderer is registered only for actual answers, not quoted documents.
export function AnswerTable(props: ComponentProps) {
  const source = useContext(FinalAnswer)
  const appearance = useResolvedAppearance()
  const scope = useThemeScope()
  const enabled =
    source !== null &&
    props.streamStatus !== 'loading' &&
    (scope?.appearance ?? appearance).tableView === 'auto'
  const data = useMemo(() => {
    if (!enabled) return null
    const rows = readSimpleTable(props.children as ReactNode)
    return rows && classifyTable(rows)
  }, [enabled, props.children])
  const original = <MarkdownTable {...props} />
  if (!data) return original
  return (
    <ErrorBoundary
      key={JSON.stringify([data.headers, data.rows])}
      fallback={() => original}
    >
      <Views data={data}>{original}</Views>
    </ErrorBoundary>
  )
}

export function AnswerListView(props: ComponentProps) {
  const source = useContext(FinalAnswer)
  const { t } = useTypedTranslation('chat.aiWorkspace')
  const rows = useMemo(
    () => (source === null ? null : datedItems(props.children as ReactNode)),
    [props.children, source],
  )
  const original = <AnswerList {...props} />
  if (!rows) return original
  return (
    <Views
      list
      key={JSON.stringify(rows)}
      data={{
        headers: [t('document.date'), t('document.event')],
        rows,
        series: [],
        views: ['timeline'],
      }}
    >
      {original}
    </Views>
  )
}
