import { useTranslation } from 'react-i18next'
import { Trash2 } from 'lucide-react'
import type { ImageBatch } from '@/api/image-generations'
import { Button } from '@/components/ui/button'
import { Attribution, type ArtworkActions } from '@/pages/images/artwork'

export function ResumeTrial({
  batch,
  actions,
}: {
  batch: ImageBatch
  actions: ArtworkActions
}) {
  const { t } = useTranslation()
  const target = batch.edit_candidate ? batch.edit_target : batch.layout_target
  const { studio, drawing } = actions
  if (
    !studio ||
    !target ||
    !(batch.edit_candidate
      ? studio.caps?.edits
      : batch.background_candidate && studio.caps?.layouts)
  )
    return null
  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      disabled={drawing.disabled}
      onClick={() => studio.open(target)}
    >
      {t(
        batch.edit_candidate
          ? 'studio.images.work.edits.resume'
          : 'studio.images.work.layout.background.resume',
      )}
    </Button>
  )
}

export function TrialCard({
  batch,
  actions,
  disabled,
}: {
  batch: ImageBatch
  actions: ArtworkActions
  disabled: boolean
}) {
  const { t } = useTranslation()
  return (
    <article className="flex flex-col justify-center gap-space-sm rounded-radius-lg border border-line-subtle bg-surface p-space-md">
      <div className="flex items-center justify-between gap-space-sm text-sm">
        {t(
          batch.edit_candidate
            ? 'studio.images.work.edits.candidate'
            : 'studio.images.work.layout.background.candidate',
        )}
        <Button
          type="button"
          size="icon-sm"
          variant="ghost"
          aria-label={t('common.delete')}
          disabled={disabled}
          onClick={() => actions.remove(batch)}
        >
          <Trash2 />
        </Button>
      </div>
      <p className="text-xs text-fg-muted">
        {t(
          (batch.edit_candidate
            ? 'studio.images.work.edits.'
            : 'studio.images.work.layout.background.') +
            (batch.edit_target || batch.layout_target ? 'history' : 'detached'),
        )}
      </p>
      <Attribution batch={batch} />
      <ResumeTrial batch={batch} actions={actions} />
    </article>
  )
}
