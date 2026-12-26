import { useMemo, useState } from 'react'
import { ChartColumn, ChartLine, ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { useTypedTranslation } from '@/locales/use-typed-translation'
import { sharesScale, type AnswerData } from './answer-data'
import {
  BarView,
  chartScale,
  colorOf,
  LineView,
  type ChartSeries,
} from './answer-chart-series'
import './answer-chart.css'

/**
 * Numeric columns of an answer's table, in their original order and with the
 * original labels. Columns in the same unit are drawn together, each in a
 * colour of its own that it keeps while others are hidden; columns that do
 * not share a scale are shown one at a time.
 */
export function AnswerChart({ data }: { data: AnswerData }) {
  const { t } = useTypedTranslation('chat.aiWorkspace')
  const { headers, rows } = data
  const compared = sharesScale(data)
  const columns = useMemo(
    () =>
      data.series.map((series, index): ChartSeries => ({
        ...series,
        name: headers[series.column],
        color: compared ? `var(--color-viz-${index + 1})` : undefined,
      })),
    [data.series, headers, compared],
  )
  const [metric, setMetric] = useState(0)
  const [hidden, setHidden] = useState<ReadonlySet<number>>(new Set())
  const [mode, setMode] = useState<'line' | 'bars'>('bars')
  const [selected, setSelected] = useState(rows.length - 1)
  const series = compared
    ? columns.filter((item) => !hidden.has(item.column))
    : [columns[metric]]
  const toggle = (column: number) => {
    const next = new Set(hidden)
    if (!next.delete(column)) next.add(column)
    // A chart of nothing says nothing: the last column stays.
    if (next.size < columns.length) setHidden(next)
  }
  const view = {
    rows,
    series,
    scale: chartScale(series, mode === 'line'),
    selected,
    onSelect: setSelected,
  }
  return (
    <div className="answer-chart">
      <div className="data-controls">
        {compared ? (
          <fieldset
            className="answer-legend"
            aria-label={t('document.columns')}
          >
            {columns.map((item) => {
              const shown = !hidden.has(item.column)
              return (
                <button
                  key={item.column}
                  type="button"
                  aria-pressed={shown}
                  aria-disabled={(shown && series.length === 1) || undefined}
                  onClick={() => toggle(item.column)}
                >
                  <span
                    aria-hidden
                    className="answer-key"
                    style={colorOf(item)}
                  />
                  {item.name}
                </button>
              )
            })}
          </fieldset>
        ) : columns.length === 1 ? (
          <strong>{columns[0].name}</strong>
        ) : (
          <SegmentedControl
            className="flex-wrap"
            size="sm"
            aria-label={t('document.metric')}
            value={String(metric)}
            onValueChange={(value) => setMetric(Number(value))}
            options={columns.map(({ name }, i) => ({
              value: String(i),
              label: name,
            }))}
          />
        )}
        <SegmentedControl
          size="sm"
          iconOnly
          aria-label={t('document.chart')}
          value={mode}
          onValueChange={setMode}
          options={[
            {
              value: 'bars',
              label: t('document.bars'),
              icon: <ChartColumn aria-hidden />,
            },
            {
              value: 'line',
              label: t('document.line'),
              icon: <ChartLine aria-hidden />,
            },
          ]}
        />
      </div>
      <div className="data-controls answer-chart-readout">
        <div className="min-w-0" aria-live="polite" aria-atomic="true">
          <div className="text-xs text-fg-muted">
            {headers[0]} · {rows[selected][0]}
          </div>
          {compared ? (
            <dl className="answer-values">
              {series.map((item) => (
                <div key={item.column}>
                  <dt>
                    <span
                      aria-hidden
                      className="answer-key"
                      style={colorOf(item)}
                    />
                    {item.name}
                  </dt>
                  <dd>{rows[selected][item.column]}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <div className="text-xl font-semibold text-accent-fg tabular-nums">
              {rows[selected][series[0].column]}
            </div>
          )}
        </div>
        <div className="flex shrink-0 gap-space-xs">
          <Button
            variant="ghost"
            size="sm"
            aria-label={t('document.previous')}
            disabled={selected === 0}
            onClick={() => setSelected(selected - 1)}
          >
            <ChevronLeft aria-hidden className="size-icon-md" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            aria-label={t('document.next')}
            disabled={selected === rows.length - 1}
            onClick={() => setSelected(selected + 1)}
          >
            <ChevronRight aria-hidden className="size-icon-md" />
          </Button>
        </div>
      </div>
      {mode === 'bars' ? <BarView {...view} /> : <LineView {...view} />}
    </div>
  )
}
