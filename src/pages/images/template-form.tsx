import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CalendarDays, LockKeyhole, Type } from 'lucide-react'
import type { LayerText } from '@/api/image-artworks'
import type { TemplateDesign, TemplateFieldInput } from '@/api/image-layouts'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useDocumentImage } from '@/hooks/use-document-image'
import { useNearArtwork } from '@/pages/images/use-near-artwork'
import type { Studio } from '@/pages/images/use-version-studio'
import { ns } from '@/pages/images/work-feedback'

const key = ns + 'template.'
type Role = TemplateFieldInput['role']
type Binding = {
  layer_id?: string
  role: Role
  movable: boolean
  caption?: LayerText
  enabled: boolean
}

export function TemplateImage({ id }: { id?: string | null }) {
  const { root, visible } = useNearArtwork<HTMLSpanElement>()
  const { objectUrl } = useDocumentImage(
    visible && id ? { kind: 'runtime', fileId: id } : null,
  )
  return (
    <span ref={root} className="template-image drawing-transparency">
      {objectUrl ? (
        <img alt="" src={objectUrl} />
      ) : (
        <Type aria-hidden="true" className="size-icon-sm text-fg-muted" />
      )}
    </span>
  )
}

function text(
  value: string,
  font_key: string,
  title: boolean,
  color = '#222222',
): LayerText {
  return {
    value,
    font_key,
    size_px: title ? 86 : 44,
    line_height_px: title ? 114 : 60,
    color,
    align: 'center',
  }
}

function toField(item: Binding): TemplateFieldInput {
  const options = { role: item.role, movable: item.movable }
  return item.layer_id
    ? { ...options, layer_id: item.layer_id }
    : { ...options, caption: item.caption! }
}

export function TemplateForm({
  studio: s,
  pending,
  save,
  cancel,
}: {
  studio: Studio
  pending: boolean
  save: (design: TemplateDesign) => void
  cancel: () => void
}) {
  const { t } = useTranslation()
  const prefix = useId()
  const draft = s.draft
  const source = draft.live
  const layers =
    source.output?.layers.filter((l) => l.z_index && l.visible && l.opacity) ??
    []
  const subjects = layers.filter((l) => !l.text)
  const faces = s.support.fonts
  const font = faces[0]?.key
  const [name, setName] = useState(() =>
    [
      s.work.title || t(ns + 'untitled'),
      s.selected ? 'V' + s.selected.number : '',
    ]
      .join(' ')
      .trim()
      .slice(0, 80),
  )
  const [protectedIds, protect] = useState(() =>
    subjects.map((l) => l.layer_id),
  )
  const [choices, setChoices] = useState<Binding[]>(() => {
    const existing = layers.filter((l) => l.text)
    // Start new captions in the artwork's ink color. Keep manual colors intact.
    const ink =
      existing.find((l) => l.layer_id === source.headline_id)?.text?.color ??
      existing[0]?.text?.color
    const rows: Binding[] = existing.map((l, i) => ({
      layer_id: l.layer_id,
      role: l.layer_id === source.headline_id ? 'headline' : 'text',
      enabled: i < 24,
      movable: !source.locked.includes(l.layer_id),
      caption: l.text ?? undefined,
    }))
    if (font && !rows.some((r) => r.role === 'headline'))
      rows.push({
        role: 'headline',
        enabled: !existing.length,
        movable: true,
        caption: text('', font, true, ink),
      })
    if (font)
      rows.push({
        role: 'date',
        enabled: false,
        movable: true,
        caption: text('', font, false, ink),
      })
    return rows
  })
  const update = (index: number, change: Partial<Binding>) =>
    setChoices((old) =>
      old.map((field, i) => (i === index ? { ...field, ...change } : field)),
    )
  const selected = choices.filter((field) => field.enabled)
  const invalid =
    !name.trim() ||
    !selected.length ||
    selected.length > 24 ||
    selected.some((field) => !field.caption?.value.trim()) ||
    (source.output?.layers.length ?? 2) +
      selected.filter((field) => !field.layer_id).length >
      100
  const toggle = (id: string) =>
    protect((items) =>
      items.includes(id) ? items.filter((x) => x !== id) : [...items, id],
    )
  return (
    <form
      className="flex min-h-0 flex-col"
      onSubmit={(e) => {
        e.preventDefault()
        if (!pending && !invalid)
          save({
            name: name.trim(),
            fields: selected.map(toField),
            protected_ids: protectedIds,
          })
      }}
    >
      <div className="template-body">
        <fieldset className="template-settings" disabled={pending}>
          <Input
            label={t(key + 'name')}
            id={prefix}
            value={name}
            maxLength={80}
            onChange={(event) => setName(event.target.value)}
            required
          />
          <section className="template-source">
            <TemplateImage id={s.selected?.thumbnail_file_id} />
            <div>
              <strong>
                {t(key + 'source', { version: s.selected?.number ?? '–' })}
              </strong>
              <p>
                {t(key + (draft.confirmed ? 'savedBoards' : 'proposedBoards'))}
              </p>
              {draft.confirmed?.candidate?.accepted && (
                <p>{t(key + 'keptBackground')}</p>
              )}
            </div>
          </section>
          <section>
            <h3 className="template-heading">
              <Type />
              {t(key + 'editable')}
            </h3>
            <p>{t(key + (source.output ? 'fieldHint' : 'flatHint'))}</p>
            {choices.map((item, i) => {
              const roleName = t(key + 'role.' + item.role)
              const taken =
                !item.enabled &&
                item.role !== 'text' &&
                choices.some(
                  (c, n) => n !== i && c.enabled && c.role === item.role,
                )
              const label = item.layer_id
                ? item.caption!.value
                : t(key + 'add', { role: roleName })
              const caption = item.caption!
              return (
                <div
                  key={item.layer_id ?? item.role}
                  className="template-choice"
                >
                  <div className="flex min-w-0 items-center gap-space-sm">
                    <Label
                      htmlFor={prefix + '-field-' + i}
                      className="flex min-w-0 flex-1 items-center gap-space-sm"
                    >
                      <Checkbox
                        id={prefix + '-field-' + i}
                        disabled={taken}
                        checked={item.enabled}
                        aria-label={label}
                        onCheckedChange={(enabled) => update(i, { enabled })}
                      />
                      <span className="truncate" title={label}>
                        {label}
                      </span>
                    </Label>
                    {item.layer_id ? (
                      <Select
                        value={item.role}
                        onValueChange={(value) => {
                          if (
                            value === 'headline' ||
                            value === 'date' ||
                            value === 'text'
                          )
                            update(i, { role: value })
                        }}
                      >
                        <SelectTrigger
                          aria-label={t(key + 'roleName', { label })}
                          className="w-auto min-w-20"
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {(['headline', 'date', 'text'] as const).map(
                            (role) => (
                              <SelectItem
                                key={role}
                                value={role}
                                disabled={
                                  role !== 'text' &&
                                  choices.some(
                                    (c, n) =>
                                      n !== i && c.enabled && c.role === role,
                                  )
                                }
                              >
                                {t(key + 'role.' + role)}
                              </SelectItem>
                            ),
                          )}
                        </SelectContent>
                      </Select>
                    ) : item.role === 'date' ? (
                      <CalendarDays className="size-icon-sm text-fg-muted" />
                    ) : null}
                  </div>
                  {item.enabled && (
                    <>
                      {!item.layer_id && (
                        <>
                          <div className="template-style">
                            <Input
                              value={caption.value}
                              maxLength={128}
                              required
                              inputSize="sm"
                              aria-label={t(key + 'initial', {
                                role: roleName,
                              })}
                              placeholder={t(key + 'initial', {
                                role: roleName,
                              })}
                              onChange={(e) =>
                                update(i, {
                                  caption: {
                                    ...caption,
                                    value: e.target.value,
                                  },
                                })
                              }
                            />
                            <Input
                              type="color"
                              className="h-8 w-9 shrink-0 p-0"
                              value={caption.color}
                              aria-label={t(key + 'color', { role: roleName })}
                              onChange={(e) =>
                                update(i, {
                                  caption: {
                                    ...caption,
                                    color: e.target.value,
                                  },
                                })
                              }
                            />
                            <Select
                              value={caption.font_key}
                              onValueChange={(value) => {
                                if (value)
                                  update(i, {
                                    caption: { ...caption, font_key: value },
                                  })
                              }}
                            >
                              <SelectTrigger
                                className="min-w-0 flex-1 truncate"
                                aria-label={t(key + 'font', { role: roleName })}
                              >
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {faces.map((face) => (
                                  <SelectItem key={face.key} value={face.key}>
                                    {face.family}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            <Select
                              value={String(caption.size_px)}
                              onValueChange={(value) => {
                                if (value)
                                  update(i, {
                                    caption: {
                                      ...caption,
                                      size_px: Number(value),
                                      line_height_px: Math.round(
                                        Number(value) * 1.34,
                                      ),
                                    },
                                  })
                              }}
                            >
                              <SelectTrigger
                                className="w-auto"
                                aria-label={t(key + 'size', { role: roleName })}
                              >
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {[24, 32, 44, 56, 68, 86, 108, 128].map(
                                  (size) => (
                                    <SelectItem key={size} value={String(size)}>
                                      {size + ' px'}
                                    </SelectItem>
                                  ),
                                )}
                              </SelectContent>
                            </Select>
                          </div>
                        </>
                      )}
                      <Label
                        htmlFor={prefix + '-move-' + i}
                        className="flex items-center gap-space-xs text-xs text-fg-muted"
                      >
                        <Checkbox
                          id={prefix + '-move-' + i}
                          checked={item.movable}
                          aria-label={t(key + 'moveField', { role: label })}
                          onCheckedChange={(movable) => update(i, { movable })}
                        />
                        {t(key + 'move')}
                      </Label>
                    </>
                  )}
                </div>
              )
            })}
            {!font && <p role="alert">{t(ns + 'errors.font_unavailable')}</p>}
            {(!selected.length || selected.length > 24) && (
              <p role="alert">{t(key + 'fieldLimit')}</p>
            )}
          </section>
          {!!subjects.length && (
            <section>
              <h3 className="template-heading">
                <LockKeyhole />
                {t(key + 'protect')}
              </h3>
              <p>{t(key + 'protectHint')}</p>
              <div className="template-subjects">
                {subjects.map((layer) => {
                  const id = layer.layer_id
                  return (
                    <Label
                      htmlFor={prefix + id}
                      className="template-choice"
                      key={id}
                    >
                      <TemplateImage id={layer.source_file_id} />
                      <span>
                        {t('studio.images.layerIndex', {
                          index: layers.indexOf(layer) + 1,
                        })}
                      </span>
                      <Checkbox
                        id={prefix + id}
                        checked={protectedIds.includes(id)}
                        onCheckedChange={() => toggle(id)}
                      />
                    </Label>
                  )
                })}
              </div>
            </section>
          )}
          <p>{t(key + 'privateHint')}</p>
        </fieldset>
      </div>
      <footer className="template-footer">
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={cancel}
        >
          {t('common.cancel')}
        </Button>
        <Button type="submit" disabled={invalid || pending} loading={pending}>
          {t(key + 'save')}
        </Button>
      </footer>
    </form>
  )
}
