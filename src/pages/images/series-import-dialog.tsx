import { useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FileUp } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import type { SeriesRow, SeriesSheet } from '@/api/image-series'
import {
  headings,
  maxImportBytes,
  readTable,
  mapTable,
  type ImportError,
} from '@/pages/images/series-import'
import {
  SeriesDialog,
  SeriesSelect,
  useFieldName,
} from '@/pages/images/series-controls'
import { ownSheet, sk, type SeriesField } from '@/pages/images/series-sheet'

type Table = Exclude<ReturnType<typeof readTable>, ImportError | null>
export function SeriesImportDialog({
  fields,
  sheet,
  apply,
  close,
}: {
  fields: SeriesField[]
  sheet: SeriesSheet
  apply: (rows: SeriesRow[]) => void
  close: () => void
}) {
  const { t } = useTranslation()
  const columns = headings(fields, t(sk + 'alias'), useFieldName(fields))
  const [raw, setRaw] = useState('')
  const [problem, warn] = useState<ImportError>()
  const [table, setTable] = useState<Table>()
  const id = useId()
  const file = useRef<HTMLInputElement>(null)
  const [reading, setReading] = useState(false)
  const mapped = table && mapTable(table.data, table.header, columns, table.map)
  const preview = Array.isArray(mapped) ? mapped : undefined
  const error =
    problem ??
    (typeof mapped === 'string'
      ? mapped
      : preview && !ownSheet({ ...sheet, rows: preview })
        ? 'tooLarge'
        : null)
  function check(input: string) {
    const next = readTable(input, columns)
    if (!next || typeof next === 'string') {
      warn(next || 'badFile')
      return
    }
    setTable(next)
    warn(undefined)
  }
  async function read(input: File) {
    if (input.size > maxImportBytes) {
      warn('tooLarge')
      return
    }
    setReading(true)
    try {
      const value = new TextDecoder('utf-8', { fatal: true }).decode(
        await input.arrayBuffer(),
      )
      setRaw(value)
      check(value)
    } catch {
      warn('badFile')
    } finally {
      setReading(false)
    }
  }
  return (
    <SeriesDialog
      title={t(sk + 'importTitle')}
      hint={t(sk + 'importHint')}
      close={close}
      footer={
        <>
          <Button
            type="button"
            variant="outline"
            onClick={() => (table ? setTable(undefined) : close())}
          >
            {t(table ? sk + 'back' : 'common.cancel')}
          </Button>
          {table ? (
            <Button
              type="button"
              disabled={!preview || !!error}
              onClick={() => {
                if (preview) apply(preview)
              }}
            >
              {t(sk + 'replace', { count: preview?.length ?? 0 })}
            </Button>
          ) : (
            <Button
              type="button"
              disabled={!raw.trim() || reading}
              onClick={() => check(raw)}
            >
              {t(sk + 'match')}
            </Button>
          )}
        </>
      }
    >
      {!table ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-space-xs">
            <Label htmlFor={id}>{t(sk + 'paste')}</Label>
            <Input
              type="file"
              className="hidden"
              ref={file}
              accept=".csv,text/csv,.tsv,text/tab-separated-values"
              onChange={(e) => {
                const f = e.target.files?.[0]
                e.target.value = ''
                if (f) void read(f)
              }}
            />
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={reading}
              onClick={() => file.current?.click()}
            >
              <FileUp />
              {t(sk + 'chooseFile')}
            </Button>
          </div>
          <Textarea
            id={id}
            rows={7}
            spellCheck={false}
            disabled={reading}
            value={raw}
            placeholder={
              columns.map((c) => c.name).join('\t') + '\n' + t(sk + 'sample')
            }
            onChange={(e) => {
              setRaw(e.target.value)
              warn(undefined)
            }}
          />
          <p>{t(sk + 'textOnly')}</p>
        </>
      ) : (
        <>
          <div className="flex items-center gap-space-sm">
            <Checkbox
              id={id}
              checked={table.header}
              onCheckedChange={(header) => setTable({ ...table, header })}
            />
            <Label htmlFor={id}>{t(sk + 'firstRow')}</Label>
          </div>
          <div className="grid gap-space-sm sm:grid-cols-2">
            {columns.map((c, i) => (
              <div key={c.key} className="grid min-w-0 gap-space-xs">
                <span className="text-xs text-fg-muted">{c.name}</span>
                <SeriesSelect
                  title={c.name}
                  value={String(table.map[i])}
                  choose={(v) =>
                    setTable({
                      ...table,
                      map: table.map.map((n, k) => (k === i ? Number(v) : n)),
                    })
                  }
                  options={[
                    {
                      value: '-1',
                      label: t(sk + (i ? 'useDefault' : 'numbered')),
                    },
                    ...table.data[0].map((val, j) => ({
                      value: String(j),
                      label: j + 1 + ' · ' + val.slice(0, 55),
                    })),
                  ]}
                />
              </div>
            ))}
          </div>
          {preview && (
            <div className="series-data">
              <table>
                <caption>
                  {t(sk + 'checkImport', { count: sheet.rows.length })}
                </caption>
                <thead>
                  <tr>
                    {columns.map((c) => (
                      <th scope="col" key={c.key}>
                        {c.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {preview.map((row, i) => (
                    <tr key={i}>
                      {columns.map((c, k) => {
                        const text = k ? row.values[c.key] : row.alias
                        return (
                          <td key={c.key}>
                            {text === undefined ? (
                              <em>{t(sk + 'useDefault')}</em>
                            ) : text.trim() ? (
                              text
                            ) : (
                              <span className="text-danger-fg">
                                {t(sk + 'blank')}
                              </span>
                            )}
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
      {error && <p role="alert">{t(sk + error)}</p>}
    </SeriesDialog>
  )
}
