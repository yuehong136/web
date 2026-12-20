import { useTranslation } from 'react-i18next'
import { APIError } from '@/api/client'
import { Button } from '@/components/ui/button'

export const ns = 'studio.images.work.'
export function WorkError({
  error,
  retry,
}: {
  error: unknown
  retry?: () => void
}) {
  const { t } = useTranslation()
  const allowed = [
    'series_busy',
    'series_limit',
    'asset_changed',
    'asset_limit',
    'asset_in_use',
    'invalid_asset',
    'series_plan_expired',
    'series_selection',
    'series_retry_failed_only',
    'series_render_failed',
    'series_blocked',
    'export_changed',
    'pack_failed',
    'series_in_use',
    'draft_changed',
    'field_required',
    'text_overflow',
    'text_overlap',
    'template_changed',
    'template_locked',
    'template_source',
    'template_limit',
    'template_in_use',
    'font_unavailable',
    'unsupported_glyph',
    'artwork_busy',
    'primary_in_use',
    'immutable_layer_source',
    'render_failed',
    'source_unavailable',
    'invalid_geometry',
    'over_budget',
    'files_only',
    'export_required',
    'render_timeout',
    'invalid_image_request',
    'invalid_version_file',
    'edit_unsupported',
    'note_required',
    'prompt_required',
    'selection_empty',
    'selection_full',
    'edit_size',
    'edit_complete',
    'edit_export_required',
    'edit_run_active',
    'already_dispatched',
    'selection_mismatch',
    'plan_expired',
    'plan_changed',
    'candidate_unavailable',
    'model_unavailable',
    'draft_limit',
  ]
  let key = 'failed'
  if (error instanceof APIError) {
    if (allowed.includes(error.message)) key = error.message
    else if (error.status === 404) key = 'gone'
    else if (error.status === 412 || error.status === 428) key = 'stale'
    else if (error.status === 413) key = 'over_budget'
    else if (error.status === 403) key = 'readOnly'
    else if (error.status === 422) key = 'invalid_image_request'
    else if (error.status === 409) key = 'conflict'
  }
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-space-xs text-sm text-danger-fg"
    >
      {t(ns + 'errors.' + key)}
      {retry && (
        <Button variant="outline" size="sm" type="button" onClick={retry}>
          {t('common.retry')}
        </Button>
      )}
    </div>
  )
}
