import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Link2,
  Plus,
  Trash2,
  TriangleAlert,
  Unlink,
  Pencil,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { SeriesIcon, useFieldName } from '@/pages/images/series-controls'
import { SeriesBackground, SeriesObjects } from '@/pages/images/series-objects'
import {
  effective,
  layoutKey,
  positionIssue,
  sk,
  validName,
} from '@/pages/images/series-sheet'
import { issueKey } from '@/pages/images/series-stage'
import type { SeriesStudio } from '@/pages/images/use-series-studio'

type Props = { s: SeriesStudio }
function CopyFields({ s }: Props) {
  const { t } = useTranslation()
  const { saved, row, format, target, board } = s
  const name = useFieldName(saved.fields)
  return (
    <section className="series-group">
      <div className="layout-row">
        <strong>{t(sk + 'copy')}</strong>
        <span className="text-xs text-fg-muted">
          {t(layoutKey + 'board.' + format)}
        </span>
      </div>
      {saved.fields.map((field) => {
        const separate = row.overrides[format]?.values[field.id] !== undefined
        const value = effective(row, field, format)
        const problem =
          !value.trim() ||
          !!(
            s.unchanged(row) &&
            board?.error &&
            !positionIssue(board.error) &&
            board.issue_layer_id === field.id
          )
        return (
          <div
            className="series-value"
            data-current={field.id === target}
            data-problem={problem}
            key={field.id}
          >
            <div className="layout-row">
              <button
                type="button"
                className="focus-ring"
                aria-pressed={field.id === target}
                disabled={s.locked}
                onClick={() => s.select(field.id)}
              >
                {name(field)}
              </button>
              <span>
                {separate ? <Unlink /> : <Link2 />}
                {t(sk + (separate ? 'separate' : 'linked'))}
              </span>
            </div>
            <button
              type="button"
              className="series-input focus-ring"
              aria-label={t(sk + 'editField', { name: name(field) })}
              disabled={s.locked}
              onClick={() => {
                s.select(field.id)
                s.edit(field)
              }}
            >
              <span>{value.trim() ? value : t(sk + 'fill')}</span>
              {problem ? <TriangleAlert /> : <Pencil />}
            </button>
            {separate && (
              <p>
                {t(sk + 'sharedValue', {
                  value:
                    row.values[field.id] ??
                    field.overrides[format] ??
                    field.value,
                })}
              </p>
            )}
          </div>
        )
      })}
    </section>
  )
}

export function SeriesInspector({ s }: Props) {
  const { t } = useTranslation()
  const id = useId()
  const { row, index, rows, locked, board, format } = s
  const issue = s.unchanged(row) && board
  return (
    <aside className="series-inspector" aria-label={t(sk + 'inspector')}>
      <section className="series-group">
        <div className="layout-row">
          <Label htmlFor={id}>{t(sk + 'alias')}</Label>
          <div className="series-inline">
            <SeriesIcon
              action={() => s.move(-1)}
              disabled={locked || !index}
              label={t(sk + 'up')}
            >
              <ArrowUp />
            </SeriesIcon>
            <SeriesIcon
              action={() => s.move(1)}
              disabled={locked || index === rows.length - 1}
              label={t(sk + 'down')}
            >
              <ArrowDown />
            </SeriesIcon>
            <SeriesIcon
              action={() => s.add(true)}
              disabled={locked || rows.length >= 10}
              label={t(sk + 'duplicate')}
            >
              <Copy />
            </SeriesIcon>
            <SeriesIcon
              action={() => s.open('remove')}
              disabled={locked || rows.length === 1}
              label={t(sk + 'deleteRow')}
            >
              <Trash2 />
            </SeriesIcon>
          </div>
        </div>
        <div className="series-alias">
          <Input
            id={id}
            inputSize="sm"
            maxLength={80}
            aria-invalid={!validName(row.alias)}
            value={row.alias}
            disabled={locked}
            onChange={(event) =>
              s.doc.update(
                { ...row, alias: event.target.value },
                row.id + '-alias',
              )
            }
          />
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={locked || rows.length >= 10}
            onClick={() => s.add()}
          >
            <Plus />
            {t(sk + 'addRow')}
          </Button>
        </div>
        {issue && !!(issue.error || issue.warnings.length) && (
          <div className="series-note" data-danger={!!issue.error}>
            <TriangleAlert />
            <div>
              {issue.error ? (
                <p>{t(issueKey(issue.error))}</p>
              ) : (
                issue.warnings.map((value) => (
                  <p key={value}>{t(issueKey(value))}</p>
                ))
              )}
              {!!issue.error && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={locked}
                  onClick={() => s.locate({ row, format, board })}
                >
                  {t(sk + 'locate')}
                </Button>
              )}
            </div>
          </div>
        )}
      </section>
      <CopyFields s={s} />
      <SeriesObjects s={s} />
      <SeriesBackground s={s} />
    </aside>
  )
}
