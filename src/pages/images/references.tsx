import { useTranslation } from 'react-i18next'
import {
  ArrowLeft,
  ArrowRight,
  Brush,
  Check,
  LoaderCircle,
  RefreshCw,
  X,
} from 'lucide-react'
import {
  DocumentImage,
  DocumentImagePreviewProvider,
} from '@/components/knowledge/document-image'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { moveReference } from '@/pages/images/draft'
import type { useReferenceUploads } from '@/pages/images/use-reference-uploads'

export function References({
  ids,
  referencesOnly = false,
  mask,
  max,
  masked,
  disabled,
  uploads,
  reorder,
  edit,
  clear,
}: {
  ids: string[]
  referencesOnly?: boolean
  mask: string | null
  max: number
  masked: number
  disabled: boolean
  uploads: ReturnType<typeof useReferenceUploads>
  reorder: (next: string[]) => void
  edit: () => void
  clear: () => void
}) {
  const { t } = useTranslation()
  const uploading = uploads.slots.some((slot) => !slot.id && !slot.failed)
  if (!ids.length && !uploads.slots.length) return null
  return (
    <div className="space-y-space-xs">
      <DocumentImagePreviewProvider resetKey={ids.join('-')}>
        <fieldset
          className="flex min-w-0 items-center gap-space-sm overflow-x-auto p-space-xs"
          aria-label={t('studio.images.references')}
        >
          {ids.map((id, index) => (
            <div
              key={id}
              className={cn(
                'flex shrink-0 items-center gap-space-2xs rounded-radius-lg border border-line-subtle p-space-2xs',
                !referencesOnly &&
                  index === 0 &&
                  'border-accent-line bg-accent-soft',
              )}
            >
              <div className="size-12 overflow-hidden rounded-radius-md bg-fill-muted">
                <DocumentImage
                  source={{ kind: 'runtime', fileId: id }}
                  alt={t(
                    !referencesOnly && index === 0
                      ? 'studio.images.base'
                      : 'studio.images.auxiliary',
                    { index: referencesOnly ? index + 1 : index },
                  )}
                  className="size-12 object-contain"
                  preview
                />
              </div>
              <div className="px-space-2xs">
                <div className="flex items-center justify-between gap-space-sm text-xs font-medium">
                  {t(
                    !referencesOnly && index === 0
                      ? 'studio.images.base'
                      : 'studio.images.auxiliary',
                    { index: referencesOnly ? index + 1 : index },
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    className="size-6"
                    disabled={disabled}
                    aria-label={t('studio.images.removeRef', {
                      index: index + 1,
                    })}
                    onClick={() => reorder(ids.filter((_, at) => at !== index))}
                  >
                    <X />
                  </Button>
                </div>
                {ids.length > 1 && (
                  <div className="flex items-center justify-between">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      className="size-6"
                      disabled={disabled || !index}
                      title={t('studio.images.moveLeft', { index: index + 1 })}
                      aria-label={t('studio.images.moveLeft', {
                        index: index + 1,
                      })}
                      onClick={() =>
                        reorder(moveReference(ids, index, index - 1))
                      }
                    >
                      <ArrowLeft />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      className="size-6"
                      disabled={disabled || index === ids.length - 1}
                      title={t('studio.images.moveRight', { index: index + 1 })}
                      aria-label={t('studio.images.moveRight', {
                        index: index + 1,
                      })}
                      onClick={() =>
                        reorder(moveReference(ids, index, index + 1))
                      }
                    >
                      <ArrowRight />
                    </Button>
                  </div>
                )}
              </div>
            </div>
          ))}
          {uploads.slots.map(({ file, id, failed }, index) => (
            <div
              key={index}
              className="flex shrink-0 items-center gap-space-xs rounded-radius-lg bg-fill-muted p-space-sm text-xs"
              aria-live="polite"
            >
              {id ? (
                <Check className="size-icon-sm text-success-fg" />
              ) : (
                !failed && (
                  <LoaderCircle className="size-icon-sm motion-safe:animate-spin" />
                )
              )}
              <span className="max-w-28 truncate">{file.name}</span>
              {failed && (
                <>
                  <span className="text-danger-fg">
                    {t('studio.images.uploadFailed')}
                  </span>
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="outline"
                    disabled={uploading}
                    aria-label={t('common.retry')}
                    onClick={() => uploads.retry(index)}
                  >
                    <RefreshCw />
                  </Button>
                </>
              )}
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                disabled={uploading}
                aria-label={t('studio.images.removeRef', {
                  index: ids.length + index + 1,
                })}
                onClick={() => uploads.remove(index)}
              >
                <X />
              </Button>
            </div>
          ))}
          {ids.length > 0 && (
            <div className="flex shrink-0 flex-col items-start gap-space-2xs">
              {masked > 0 && (
                <Button
                  type="button"
                  variant={mask ? 'secondary' : 'ghost'}
                  size="sm"
                  disabled={disabled || ids.length > masked}
                  onClick={edit}
                >
                  <Brush />
                  {t(
                    mask
                      ? 'studio.images.changeSelection'
                      : 'studio.images.select',
                  )}
                </Button>
              )}
              {mask && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={disabled}
                  onClick={clear}
                >
                  <X />
                  {t('studio.images.clear')}
                </Button>
              )}
            </div>
          )}
          <span className="shrink-0 px-space-xs text-xs text-fg-muted tabular-nums">
            {ids.length + uploads.slots.length}/{max}
          </span>
        </fieldset>
      </DocumentImagePreviewProvider>
      {uploads.slots.some((slot) => slot.failed) && (
        <p role="alert" className="text-xs text-danger-fg">
          {t('studio.images.uploadBlocked')}
        </p>
      )}
      {masked > 0 && ids.length > masked && (
        <p className="text-xs text-fg-muted">
          {t('studio.images.selectionLimit', { max: masked })}
        </p>
      )}
    </div>
  )
}
