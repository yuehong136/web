import { memo, useMemo, useRef, type FC, type RefObject } from 'react'
import { parse } from 'papaparse'
import { useTranslation } from 'react-i18next'
import { findRows } from '@/lib/knowledge/quote-anchor'
import type { SourceLocation } from '@/lib/knowledge/source-location'
import type { CSVData, OnLocate } from '../types'
import { PassageBar } from './passage-controls'
import { areaOf, scrollTarget, scrollToPlace } from './passage-places'
import { ErrorState } from './preview-state'
import { useRenderedPassage } from './use-passage'

/** Rows this close belong to one place, even if one of them says too little
 * to be recognised. */
const ROW_GAP = 3

const joinRows = (rows: number[]): [first: number, last: number][] => {
  const runs: [number, number][] = []
  for (const row of rows) {
    const run = runs[runs.length - 1]
    if (run && row - run[1] <= ROW_GAP) run[1] = row
    else runs.push([row, row])
  }
  return runs
}

// Thousands of rows stay as they are while the reader steps through a passage.
const CsvTable = memo(
  ({
    data,
    body,
  }: {
    data: CSVData
    body: RefObject<HTMLTableSectionElement | null>
  }) => {
    const { t } = useTranslation()
    return (
      <table className="min-w-full divide-y divide-line overflow-hidden rounded-radius-lg border border-line">
        <thead className="bg-surface">
          <tr>
            {data.headers.map((header, index) => (
              <th
                key={`header-${index}`}
                className="border-b border-line bg-sunken px-space-base py-space-sm text-left text-xs font-semibold tracking-wider text-fg uppercase"
              >
                {header ||
                  t('knowledge.preview.columnLabel', { no: index + 1 })}
              </th>
            ))}
          </tr>
        </thead>
        <tbody ref={body} className="divide-y divide-line">
          {data.rows.map((row, rowIndex) => (
            <tr
              key={`row-${rowIndex}`}
              className="transition-colors hover:bg-fill-hover"
            >
              {row.map((cell, cellIndex) => (
                <td
                  key={`cell-${rowIndex}-${cellIndex}`}
                  className="px-space-base py-space-sm text-sm whitespace-nowrap text-fg-muted"
                >
                  {cell || '-'}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    )
  },
)

const CsvPreviewInner: FC<{
  content?: string
  sourceUrl: string
  location?: SourceLocation
  onLocate?: OnLocate
}> = ({ content, sourceUrl, location, onLocate }) => {
  const { t } = useTranslation()
  const scroller = useRef<HTMLDivElement>(null)
  const body = useRef<HTMLTableSectionElement>(null)

  const data = useMemo<CSVData | null>(() => {
    if (content === undefined) return null
    const result = parse<string[]>(content, {
      header: false,
      skipEmptyLines: false,
    })

    const rows = result.data as string[][]
    const headers = rows[0] || []
    const dataRows = rows.slice(1)

    return { headers, rows: dataRows }
  }, [content])

  const passage = useRenderedPassage({
    location,
    onLocate,
    frame: scroller,
    rendered: data,
    find: ({ text }) => {
      const rows = body.current?.rows
      if (!data || !rows) return []
      return joinRows(findRows(data.rows, text)).map(([first, last]) =>
        Array.prototype.slice.call(rows, first, last + 1),
      )
    },
    reveal: (places, animate) => {
      const area = areaOf(places)
      if (!scroller.current || !area) return
      const { top } = scrollTarget(scroller.current, area)
      // A row is as wide as the table; the reader keeps the column they are at.
      scrollToPlace(
        scroller.current,
        { top, left: scroller.current.scrollLeft },
        animate,
      )
    },
  })

  if (content === undefined) {
    return (
      <ErrorState
        fileKind="csv"
        title={t('knowledge.preview.csvLoadFailed')}
        message={t('knowledge.preview.csvLoadFailed')}
        url={sourceUrl}
      />
    )
  }

  if (!data) {
    return (
      <ErrorState
        fileKind="csv"
        title={t('knowledge.preview.csvEmpty')}
        url={sourceUrl}
      />
    )
  }

  return (
    <div className="flex h-full w-full flex-col">
      <PassageBar
        index={passage.index}
        count={passage.count}
        onGo={passage.go}
      />
      <div
        ref={scroller}
        className="scroll-area min-h-0 flex-1 overflow-auto bg-surface p-space-base"
      >
        <CsvTable data={data} body={body} />
      </div>
    </div>
  )
}

export const CsvPreview = memo(CsvPreviewInner)
