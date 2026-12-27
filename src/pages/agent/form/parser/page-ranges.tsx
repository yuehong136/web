import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Plus, Trash2 } from 'lucide-react'
import { useController, useFormContext } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { allPdfPages, uploadsWholePdf } from './pdf-pages'
import {
  hasCustomPdfPages,
  pdfPageRange,
  type ParserFormValues,
  type PdfPageRange,
} from './schema'
import { FIELD_LABEL_CLASSNAME } from './constants'

export function PdfPageRanges({
  index,
  method,
}: {
  index: number
  method?: string
}) {
  const { t } = useTranslation()
  const { control } = useFormContext<ParserFormValues>()
  const { field } = useController({
    control,
    name: `setups.${index}.pages` as const,
  })
  // Keep malformed imported selections invalid and editable. Never turn
  // an unreadable value into an implicit full-document upload.
  const pages: PdfPageRange[] = Array.isArray(field.value)
    ? field.value.map((pair) =>
        Array.isArray(pair) && pair.length === 2 ? pair : [0, 0],
      )
    : [[0, 0]]
  const unsupported = uploadsWholePdf(method)
  if (unsupported && !hasCustomPdfPages(pages)) return null
  const invalid = pages.some((range) => !pdfPageRange.safeParse(range).success)

  function change(row: number, col: 0 | 1, value: string) {
    const next = pages.slice()
    const current = pages[row]!
    const pair: PdfPageRange = [current[0], current[1]]
    pair[col] = Number(value)
    next[row] = pair
    field.onChange(next)
  }

  return (
    <fieldset className="min-w-0 space-y-space-sm">
      <legend className={FIELD_LABEL_CLASSNAME}>
        {t('flow.pdfPageRanges')}
      </legend>
      <p className="text-xs text-fg-muted">{t('flow.pdfPageRangesHint')}</p>
      {pages.map((pair, row) => {
        const error = !pdfPageRange.safeParse(pair).success
        return (
          <div key={row} className="flex min-w-0 items-center gap-space-sm">
            {([0, 1] as const).map((col) => (
              <Input
                key={col}
                ref={row === 0 && col === 0 ? field.ref : undefined}
                type="number"
                min={1}
                step={1}
                inputMode="numeric"
                className="min-w-0 flex-1"
                data-pdf-page={col === 0 ? 'from' : 'to'}
                aria-label={t(
                  col === 0 ? 'flow.pdfPageFrom' : 'flow.pdfPageTo',
                  { number: row + 1 },
                )}
                aria-invalid={error || unsupported}
                value={pair[col] || ''}
                disabled={unsupported}
                onChange={(event) => change(row, col, event.target.value)}
                onBlur={field.onBlur}
              />
            ))}
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              aria-label={t('flow.pdfPageRemove', { number: row + 1 })}
              onClick={() => field.onChange(pages.filter((_, i) => i !== row))}
            >
              <Trash2 aria-hidden />
            </Button>
          </div>
        )
      })}
      {(unsupported || invalid) && (
        <p role="alert" className="text-sm text-danger-fg">
          {t(unsupported ? 'flow.pdfPageUnsupported' : 'flow.pdfPageInvalid')}
        </p>
      )}
      {!unsupported && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => field.onChange([...pages, [1, allPdfPages]])}
        >
          <Plus aria-hidden />
          {t('flow.pdfPageAdd')}
        </Button>
      )}
    </fieldset>
  )
}
