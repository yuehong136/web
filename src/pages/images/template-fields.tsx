import { useTranslation } from 'react-i18next'
import {
  Link2,
  Unlink2,
  LockKeyhole,
  Redo2,
  Undo2,
  LayoutTemplate,
} from 'lucide-react'
import type { LayoutBoard, TemplateField } from '@/api/image-layouts'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { fieldValue } from '@/pages/images/layout-objects'
import type { StudioDraft } from '@/pages/images/use-studio-draft'
import { ns } from '@/pages/images/work-feedback'
import '@/pages/images/templates.css'

const key = ns + 'template.'
export function TemplateFields({
  draft,
  board,
  target,
  select,
}: {
  draft: StudioDraft
  board: LayoutBoard
  target?: string
  select: (id: string) => void
}) {
  const { t } = useTranslation()
  const template = draft.live.template
  if (!template) return null
  const name = t(ns + 'layout.board.' + board.id)
  const fields = template.fields
  function change(f: TemplateField, value: string) {
    const local = f.overrides[board.id] !== undefined
    draft.updateField(
      local
        ? { ...f, overrides: { ...f.overrides, [board.id]: value } }
        : { ...f, caption: { ...f.caption, value } },
      f.layer_id + '/' + (local ? board.id : 'shared'),
    )
  }
  function toggle(f: TemplateField) {
    const overrides = { ...f.overrides }
    if (overrides[board.id] === undefined) overrides[board.id] = f.caption.value
    else delete overrides[board.id]
    draft.updateField({ ...f, overrides })
    select(f.layer_id)
  }
  return (
    <section
      className="layout-fields template-fill"
      aria-label={t(key + 'editing')}
    >
      <div className="layout-row">
        <strong className="min-w-0">
          <LayoutTemplate className="size-icon-sm shrink-0" />
          <span className="truncate" title={template.name}>
            {template.name}
          </span>
        </strong>
        <div className="flex shrink-0">
          <Button
            variant="ghost"
            size="icon-sm"
            type="button"
            aria-label={t(ns + 'undo')}
            title={t(ns + 'undo')}
            disabled={!draft.undo}
            onClick={draft.undo}
          >
            <Undo2 />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            type="button"
            aria-label={t(ns + 'redo')}
            title={t(ns + 'redo')}
            disabled={!draft.redo}
            onClick={draft.redo}
          >
            <Redo2 />
          </Button>
        </div>
      </div>
      <p>{t(key + 'editingHint', { count: template.protected_ids.length })}</p>
      {fields.map((field, index) => {
        const id = field.layer_id
        const local = field.overrides[board.id] !== undefined
        const other = Object.keys(field.overrides)
          .filter((key) => key !== board.id)
          .map((key) => t(ns + 'layout.board.' + key))
        const label =
          field.role === 'text'
            ? t(key + 'role.text') + ' ' + (index + 1)
            : t(key + 'role.' + field.role)
        const edit = t(key + (local ? 'restoreName' : 'soloName'), {
          field: label,
          board: name,
        })
        const value = fieldValue(field, board.id)
        return (
          <div key={id} className="template-slot" data-selected={target === id}>
            <div className="layout-row">
              <strong>
                {!field.movable && (
                  <LockKeyhole
                    className="size-icon-xs"
                    aria-label={t(key + 'fixedPosition')}
                  />
                )}
                {label}
              </strong>
              <Button
                type="button"
                size="sm"
                variant={local ? 'secondary' : 'ghost'}
                aria-label={edit}
                title={edit}
                onClick={() => toggle(field)}
              >
                {local ? <Link2 /> : <Unlink2 />}
                {t(key + (local ? 'restore' : 'solo'), { board: name })}
              </Button>
            </div>
            <Textarea
              rows={2}
              maxLength={4096}
              aria-label={label}
              data-field-id={id}
              value={value}
              aria-invalid={!value.trim()}
              className="min-h-14 resize-y text-sm"
              onFocus={() => select(id)}
              onBlur={draft.endTyping}
              onChange={(e) => change(field, e.target.value)}
            />
            {local ? (
              <p>
                {t(key + 'override', {
                  board: name,
                  value: field.caption.value,
                })}
              </p>
            ) : other.length ? (
              <p>{t(key + 'otherOverrides', { boards: other.join(' · ') })}</p>
            ) : null}
          </div>
        )
      })}
    </section>
  )
}
