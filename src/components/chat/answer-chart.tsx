import { useState } from 'react'
import { ChartColumn, ChartLine, ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { useTypedTranslation } from '@/locales/use-typed-translation'
import type { AnswerData } from './answer-data'

// Preserve categorical order and the original data labels. Bars start at zero.
// Lines fit the measured range with labelled bounds and a little headroom.
export function AnswerChart({ data }: { data: AnswerData }) {
  const { t } = useTypedTranslation('chat.aiWorkspace')
  const { headers, rows, series } = data
  const [metric, setMetric] = useState(0)
  const [mode, setMode] = useState<'line' | 'bars'>('bars')
  const [selected, setSelected] = useState(rows.length - 1)
  const { values, column, unit } = series[metric]
  const min = Math.min(...values)
  const max = Math.max(...values)
  const percent = unit === '%' && min >= 0 && max <= 100
  const fit = mode === 'line' && min !== max
  const padding = (max - min) / 5
  const low = fit
    ? Math.max(min - padding, min >= 0 ? 0 : -Infinity)
    : Math.min(0, min)
  const high = fit
    ? Math.min(max + padding, percent ? 100 : Infinity)
    : percent
      ? 100
      : Math.max(0, max)
  const span = high - low || 1
  const tick = (value: number) => Number(value.toPrecision(8)).toString()
  const pct = (v: number) => (100 * (v - low)) / span
  const x = (i: number) => (100 * i) / (rows.length - 1)
  const y = (value: number) => (high === low ? 50 : 100 - pct(value))
  const label = (i: number) => rows[i][0] + ' · ' + rows[i][column]
  const points = values.map((v, i) => [x(i), y(v)].join(',')).join(' ')
  return (
    <div className="answer-chart">
      <div className="data-controls">
        {series.length === 1 ? (
          <strong>{headers[column]}</strong>
        ) : (
          <SegmentedControl
            className="flex-wrap"
            size="sm"
            aria-label={t('document.metric')}
            value={String(metric)}
            onValueChange={(value) => setMetric(Number(value))}
            options={series.map((s, i) => ({
              value: String(i),
              label: headers[s.column],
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
        <div aria-live="polite" aria-atomic="true">
          <div className="text-xs text-fg-muted">
            {headers[0]} · {rows[selected][0]}
          </div>
          <div className="text-xl font-semibold text-accent-fg tabular-nums">
            {rows[selected][column]}
          </div>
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
      {mode === 'bars' ? (
        <div className="answer-bars">
          {values.map((value, i) => (
            <button
              key={i}
              type="button"
              aria-pressed={selected === i}
              aria-label={label(i)}
              onClick={() => setSelected(i)}
              onFocus={() => setSelected(i)}
              onPointerEnter={(e) => {
                if (e.pointerType === 'mouse') setSelected(i)
              }}
            >
              <span>{rows[i][0]}</span>
              <span className="answer-track" aria-hidden>
                <span
                  className="answer-bar"
                  style={{
                    left: Math.min(pct(0), pct(value)) + '%',
                    width: Math.abs(pct(value) - pct(0)) + '%',
                  }}
                />
                <span className="answer-zero" style={{ left: pct(0) + '%' }} />
              </span>
              <span className="text-end tabular-nums">{rows[i][column]}</span>
            </button>
          ))}
        </div>
      ) : (
        <div className="answer-plot-scroll">
          <div
            className="answer-plot"
            style={{ minWidth: values.length * 2 + 'rem' }}
          >
            <div className="answer-scale" aria-hidden>
              <span>
                {tick(high)}
                {unit}
              </span>
              <span>
                {tick(low)}
                {unit}
              </span>
            </div>
            <div className="answer-line">
              <div className="answer-points">
                <svg
                  aria-hidden
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                >
                  {[0, 25, 50, 75, 100].map((n) => (
                    <line
                      key={n}
                      x1="0"
                      x2="100"
                      y1={n}
                      y2={n}
                      stroke="var(--color-line-subtle)"
                      vectorEffect="non-scaling-stroke"
                    />
                  ))}
                  {low <= 0 && high >= 0 && (
                    <line
                      x1="0"
                      x2="100"
                      y1={y(0)}
                      y2={y(0)}
                      stroke="var(--color-line-strong)"
                      vectorEffect="non-scaling-stroke"
                    />
                  )}
                  <line
                    x1={x(selected)}
                    x2={x(selected)}
                    y1="0"
                    y2="100"
                    stroke="currentColor"
                    strokeDasharray="3 4"
                    vectorEffect="non-scaling-stroke"
                  />
                  <polyline
                    points={points}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinejoin="round"
                    vectorEffect="non-scaling-stroke"
                  />
                </svg>
                {values.map((value, i) => (
                  <button
                    key={i}
                    type="button"
                    className="answer-point"
                    style={{ left: x(i) + '%', top: y(value) + '%' }}
                    title={label(i)}
                    aria-label={label(i)}
                    aria-pressed={selected === i}
                    onClick={() => setSelected(i)}
                    onFocus={() => setSelected(i)}
                    onPointerEnter={(e) => {
                      if (e.pointerType === 'mouse') setSelected(i)
                    }}
                  />
                ))}
              </div>
              <div className="answer-ends text-xs text-fg-muted">
                <span>{rows[0][0]}</span>
                <span>{rows[rows.length - 1][0]}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
