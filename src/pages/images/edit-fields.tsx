import { useState, useId } from 'react'
import { Label } from '@/components/ui/label'
import { useTranslation } from 'react-i18next'
import { Eraser, Scan, MapPin, Trash2 } from 'lucide-react'
import { MAX_MARKS, type EditTask } from '@/api/image-edits'
import { ProviderLogo } from '@/components/patterns/provider-logo'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { SelectWithSearch } from '@/components/ui/select-with-search'
import { Slider } from '@/components/ui/slider'
import { Textarea } from '@/components/ui/textarea'
import { editNs as k, supportsTool } from '@/pages/images/edit-geometry'
import type { Marks } from '@/pages/images/use-edit-marks'
import type { Session } from '@/pages/images/use-edit-session'

export function EditModel({ session: d }: { session: Session }) {
  const { t } = useTranslation()
  if (!d.models.length) return <p>{t(k + 'noModel')}</p>
  return (
    <SelectWithSearch
      ariaLabel={t('flow.imageGenerationModel')}
      value={d.model?.id ?? ''}
      disabled={d.blocked}
      options={d.models.map((item) => ({
        value: item.id,
        label: item.name,
        description: [
          item.provider_name,
          item.instance_name,
          item.image_generation.edit_modes
            ?.map((mode) => t(k + 'method.' + mode))
            .join(' · '),
        ]
          .filter(Boolean)
          .join(' · '),
        icon: (
          <ProviderLogo provider={item.provider_name} size="xs" tile={false} />
        ),
      }))}
      placeholder={t('flow.selectModel')}
      onChange={d.selectModel}
    />
  )
}

export function EditFields({ session: d, m }: { session: Session; m: Marks }) {
  const { t } = useTranslation()
  const label = useId()
  const [switchTo, ask] = useState<EditTask['mode']>()
  const { task } = m
  const marks = task.marks
  const selected = marks[m.index]
  const strict = task.mode === 'strict'
  const typing = {
    onCompositionStart: () => d.compose(true),
    onCompositionEnd: () => d.compose(false),
    onBlur: () => d.compose(false),
  }
  const changeMode = (next: EditTask['mode']) => {
    if (marks.some((mark) => !supportsTool(next, mark.kind))) ask(next)
    else m.mode(next)
  }
  return (
    <>
      <SegmentedControl<EditTask['mode']>
        value={task.mode}
        fullWidth
        size="sm"
        aria-label={t(k + 'mode')}
        disabled={m.locked}
        onValueChange={changeMode}
        options={[
          { value: 'guide', label: t(k + 'guide'), icon: <MapPin /> },
          { value: 'strict', label: t(k + 'strict'), icon: <Scan /> },
        ]}
      />
      <p className="edit-help">
        {t(k + (strict ? 'strictScope' : 'guideScope'))}
      </p>
      {strict && (
        <div className="edit-row text-xs">
          <span className="shrink-0 text-fg-muted">{t(k + 'feather')}</span>
          <Slider
            className="mx-space-sm min-w-0 flex-1"
            aria-label={t(k + 'feather')}
            aria-valuetext={
              task.feather_px ? task.feather_px + ' px' : t(k + 'hardEdge')
            }
            min={0}
            max={64}
            step={1}
            value={[task.feather_px]}
            disabled={m.locked}
            onValueChange={([value]) => m.feather(value)}
          />
          <span className="shrink-0 tabular-nums">
            {task.feather_px ? task.feather_px + ' px' : t(k + 'hardEdge')}
          </span>
        </div>
      )}
      <Label htmlFor={label} className="edit-label">
        {t(k + 'prompt')}
        <Textarea
          id={label}
          rows={3}
          maxLength={2000}
          disabled={m.locked}
          placeholder={t(k + 'promptHint')}
          className="min-h-16"
          value={task.prompt}
          aria-label={t(k + 'prompt')}
          {...typing}
          onChange={(e) => d.patch({ ...task, prompt: e.target.value })}
        />
      </Label>
      <section className="edit-notes" aria-label={t(k + 'notes')}>
        <div className="edit-row">
          <strong>{t(k + 'notes')}</strong>
          <span className="edit-help">
            {marks.length} / {MAX_MARKS}
          </span>
        </div>
        {!marks.length ? (
          <p className="edit-help">
            {t(k + (strict ? 'emptyStrict' : 'emptyGuide'))}
          </p>
        ) : (
          marks.map((mark, i) => {
            const label = t(k + 'note', { n: i + 1 })
            return (
              <div key={i} className="edit-note" data-selected={m.index === i}>
                <div className="edit-row">
                  <button
                    type="button"
                    className="edit-note-title"
                    aria-pressed={m.index === i}
                    onClick={() => m.focus(i, mark.kind !== 'erase')}
                  >
                    <span className="edit-number">{i + 1}</span>
                    {mark.kind === 'erase' ? (
                      <Eraser className="size-icon-sm" />
                    ) : null}
                    {t(k + 'tool.' + mark.kind)}
                    {m.index !== i && mark.kind !== 'erase' && (
                      <span className="truncate font-normal text-fg-muted">
                        {mark.note || t(k + 'usesPrompt')}
                      </span>
                    )}
                  </button>
                  {!m.locked && (
                    <Button
                      type="button"
                      size="icon-sm"
                      variant="ghost"
                      aria-label={t(k + 'removeMark', { n: i + 1 })}
                      onClick={() => m.remove(i)}
                    >
                      <Trash2 />
                    </Button>
                  )}
                </div>
                {i === m.index && selected.kind !== 'erase' && (
                  <Textarea
                    rows={2}
                    maxLength={600}
                    className="min-h-14"
                    ref={m.note}
                    aria-label={label}
                    disabled={m.locked}
                    value={selected.note}
                    {...typing}
                    placeholder={t(k + 'noteHint')}
                    onChange={(e) =>
                      m.replace(i, { ...selected, note: e.target.value }, false)
                    }
                  />
                )}
              </div>
            )
          })
        )}
      </section>
      <ConfirmDialog
        open={!!switchTo}
        onOpenChange={(open) => {
          if (!open) ask(undefined)
        }}
        title={t(k + 'switchMode')}
        description={t(k + 'switchHint')}
        onConfirm={() => {
          if (switchTo) m.mode(switchTo)
          ask(undefined)
        }}
      />
    </>
  )
}
