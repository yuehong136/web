import { useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link2, Unlink, RotateCcw, Check } from 'lucide-react'
import type { SeriesFormat } from '@/api/image-series'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Label } from '@/components/ui/label'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { Textarea } from '@/components/ui/textarea'
import { SeriesDialog, useFieldName } from '@/pages/images/series-controls'
import {
  change,
  effective,
  layoutKey,
  linked,
  positionIssue,
  printable,
  sk,
  type SeriesField,
} from '@/pages/images/series-sheet'
import { issueKey } from '@/pages/images/series-stage'
import type { SeriesStudio } from '@/pages/images/use-series-studio'

export function SeriesFieldDialog({
  s,
  field,
}: {
  s: SeriesStudio
  field: SeriesField
}) {
  const { t } = useTranslation()
  const { row, format, board, doc } = s
  const name = useFieldName(s.saved.fields)(field)
  const id = useId()
  const ref = useRef<HTMLTextAreaElement>(null)
  const formats = linked(row, field.id)
  const separate = !formats.includes(format)
  const [scope, choose] = useState<'one' | 'row'>(separate ? 'one' : 'row')
  const [discard, ask] = useState(false)
  const [reset, askReset] = useState(false)
  const initial = effective(row, field, format)
  const [text, type] = useState(initial)
  const blank = !text.trim()
  const invalid = !printable(text) || [...text].length > 4096
  const shared = scope === 'row'
  const label = (f: SeriesFormat) => t(layoutKey + 'board.' + f)
  const changeScope = shared ? undefined : format
  const inherit = row.values[field.id] ?? field.overrides[format] ?? field.value
  const modified = text !== initial || (!shared && !separate)
  const stop = () => s.edit(undefined)
  function apply(value: string | undefined) {
    doc.update(change(row, changeScope, 'values', field.id, value))
    stop()
  }
  const problem =
    board?.issue_layer_id === field.id &&
    !positionIssue(board.error) &&
    board.error
  return (
    <SeriesDialog
      initialFocus={ref}
      title={t(sk + 'editField', { name })}
      hint={row.alias + ' · ' + label(format)}
      close={() => (modified ? ask(true) : stop())}
      footer={
        <>
          <Button type="button" variant="outline" onClick={stop}>
            {t('common.cancel')}
          </Button>
          <Button
            type="button"
            disabled={invalid || s.locked || !modified}
            onClick={() => apply(text)}
          >
            <Check />
            {shared
              ? t(sk + 'syncCount', { count: formats.length })
              : t(sk + 'only', { format: label(format) })}
          </Button>
        </>
      }
    >
      {!separate && (
        <SegmentedControl
          fullWidth
          aria-label={t(sk + 'scope')}
          value={scope}
          onValueChange={choose}
          options={[
            { value: 'row', label: t(sk + 'linked'), icon: <Link2 /> },
            {
              value: 'one',
              label: t(sk + 'only', { format: label(format) }),
              icon: <Unlink />,
            },
          ]}
        />
      )}
      <div className="grid gap-space-xs">
        <Label htmlFor={id}>{name}</Label>
        <Textarea
          id={id}
          ref={ref}
          rows={3}
          maxLength={4096}
          aria-invalid={invalid || blank}
          value={text}
          onChange={(event) => type(event.target.value)}
          onKeyDown={(event) => {
            if (
              (event.metaKey || event.ctrlKey) &&
              event.key === 'Enter' &&
              !event.nativeEvent.isComposing &&
              !invalid &&
              modified &&
              !s.locked
            ) {
              event.preventDefault()
              apply(text)
            }
          }}
        />
        {invalid ? (
          <p role="alert">{t(sk + 'badText')}</p>
        ) : blank ? (
          <p role="alert">{t(sk + 'blank')}</p>
        ) : problem && text === initial ? (
          <p role="alert">{t(issueKey(problem))}</p>
        ) : null}
      </div>
      {shared ? (
        <div className="grid gap-space-xs">
          <p>
            {t(sk + 'affects', { formats: formats.map(label).join(' · ') })}
          </p>
          <div className="series-diff">
            {formats.map((f) => (
              <div key={f}>
                <strong>{label(f)}</strong>
                <span>{effective(row, field, f) || '—'}</span>
                <span>→</span>
                <span>{text || '—'}</span>
              </div>
            ))}
          </div>
          {row.values[field.id] !== undefined && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => askReset(true)}
            >
              <RotateCcw />
              {t(sk + 'defaultCount', { count: formats.length })}
            </Button>
          )}
        </div>
      ) : (
        <div className="grid gap-space-xs">
          <p>{t(sk + 'sharedValue', { value: inherit || '—' })}</p>
          {separate && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => apply(undefined)}
            >
              <Link2 />
              {t(sk + 'resetText')}
            </Button>
          )}
        </div>
      )}
      {discard && (
        <ConfirmDialog
          open
          title={t(sk + 'discardText')}
          description={t(sk + 'discardTextHint')}
          onOpenChange={ask}
          confirmLabel={t(sk + 'discard')}
          onConfirm={stop}
        />
      )}
      {reset && (
        <ConfirmDialog
          open
          title={t(sk + 'defaultCount', { count: formats.length })}
          description={t(sk + 'affects', {
            formats: formats.map(label).join(' · '),
          })}
          onOpenChange={askReset}
          confirmLabel={t(sk + 'useDefault')}
          onConfirm={() => apply(undefined)}
        />
      )}
    </SeriesDialog>
  )
}
