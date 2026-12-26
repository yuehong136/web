import type { CSSProperties } from 'react'
import type { AnswerData, Series } from './answer-data'

/** A column on the chart. A column compared with others has its own colour. */
export interface ChartSeries extends Series {
  name: string
  color?: string
}

export interface ChartScale {
  low: number
  high: number
  /** Where a value lies between the two, in percent. */
  at: (value: number) => number
}

/**
 * One scale for every column that is shown. Bars start at zero; lines fit the
 * measured range with a little headroom.
 */
export function chartScale(series: Series[], fitted: boolean): ChartScale {
  const values = series.flatMap((column) => column.values)
  const min = Math.min(...values)
  const max = Math.max(...values)
  const percent = series[0].unit === '%' && min >= 0 && max <= 100
  const fit = fitted && min !== max
  const padding = (max - min) / 5
  const low = fit
    ? Math.max(min - padding, min >= 0 ? 0 : -Infinity)
    : Math.min(0, min)
  const high = fit
    ? Math.min(max + padding, percent ? 100 : Infinity)
    : percent
      ? 100
      : Math.max(0, max)
  return {
    low,
    high,
    at: (value) => (high === low ? 50 : (100 * (value - low)) / (high - low)),
  }
}

export const colorOf = ({ color }: ChartSeries) =>
  color ? ({ '--series': color } as CSSProperties) : undefined

interface ViewProps {
  rows: AnswerData['rows']
  series: ChartSeries[]
  scale: ChartScale
  selected: number
  onSelect: (row: number) => void
}

/**
 * One control for each row, named with every value it draws, so that the
 * keyboard and a screen reader get to all of them.
 */
const rowControl = (
  { rows, series, selected, onSelect }: ViewProps,
  row: number,
) => {
  const label = (named: boolean) =>
    [
      rows[row][0],
      ...series.map(({ name, column }) =>
        named ? `${name} ${rows[row][column]}` : rows[row][column],
      ),
    ].join(' · ')
  return {
    type: 'button' as const,
    'aria-pressed': selected === row,
    'aria-label': label(Boolean(series[0].color)),
    // What the row says when text is selected across the chart.
    'data-row': label(true),
    onClick: () => onSelect(row),
    onFocus: () => onSelect(row),
    onPointerEnter: (event: { pointerType: string }) => {
      if (event.pointerType === 'mouse') onSelect(row)
    },
  }
}

export function BarView(props: ViewProps) {
  const { rows, series, scale } = props
  const zero = scale.low === scale.high ? 0 : scale.at(0)
  return (
    <div className="answer-bars">
      {rows.map((row, i) => (
        <button key={i} {...rowControl(props, i)}>
          <span>{row[0]}</span>
          <span className="answer-group">
            {series.map((item) => {
              const end =
                scale.low === scale.high ? 0 : scale.at(item.values[i])
              return (
                <span key={item.column} className="answer-group-row">
                  <span className="answer-track" aria-hidden>
                    <span
                      className="answer-bar"
                      style={{
                        ...colorOf(item),
                        left: `${Math.min(zero, end)}%`,
                        width: `${Math.abs(end - zero)}%`,
                      }}
                    />
                    <span
                      className="answer-zero"
                      style={{ left: `${zero}%` }}
                    />
                  </span>
                  <span className="text-end tabular-nums">
                    {row[item.column]}
                  </span>
                </span>
              )
            })}
          </span>
        </button>
      ))}
    </div>
  )
}

const tick = (value: number) => Number(value.toPrecision(8)).toString()

export function LineView(props: ViewProps) {
  const { rows, series, scale, selected } = props
  const { low, high } = scale
  const step = 100 / (rows.length - 1)
  const y = (value: number) => 100 - scale.at(value)
  const { unit } = series[0]
  const guide = (at: number, color: string) => (
    <line
      key={`${color}-${at}`}
      x1="0"
      x2="100"
      y1={at}
      y2={at}
      stroke={color}
      vectorEffect="non-scaling-stroke"
    />
  )
  return (
    <div className="answer-plot-scroll">
      <div
        className="answer-plot"
        style={{ minWidth: `${rows.length * 2}rem` }}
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
            <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none">
              {[0, 25, 50, 75, 100].map((at) =>
                guide(at, 'var(--color-line-subtle)'),
              )}
              {low <= 0 && high >= 0 && guide(y(0), 'var(--color-line-strong)')}
              <line
                x1={selected * step}
                x2={selected * step}
                y1="0"
                y2="100"
                stroke="currentColor"
                strokeDasharray="3 4"
                vectorEffect="non-scaling-stroke"
              />
              {series.map((item) => (
                <polyline
                  key={item.column}
                  className="answer-series"
                  style={colorOf(item)}
                  points={item.values
                    .map((value, i) => `${i * step},${y(value)}`)
                    .join(' ')}
                />
              ))}
            </svg>
            {series.map((item) =>
              item.values.map((value, i) => (
                <span
                  key={`${item.column}-${i}`}
                  aria-hidden
                  className="answer-point"
                  data-selected={selected === i || undefined}
                  style={{
                    ...colorOf(item),
                    left: `${i * step}%`,
                    top: `${y(value)}%`,
                  }}
                />
              )),
            )}
            {rows.map((_, i) => {
              const reach = (from: number) =>
                `max(-0.75rem, ${from - step / 2}%)`
              return (
                <button
                  key={i}
                  {...rowControl(props, i)}
                  className="answer-column"
                  style={{
                    left: reach(i * step),
                    right: reach(100 - i * step),
                  }}
                />
              )
            })}
          </div>
          <div className="answer-ends text-xs text-fg-muted">
            <span>{rows[0][0]}</span>
            <span>{rows[rows.length - 1][0]}</span>
          </div>
        </div>
      </div>
    </div>
  )
}
