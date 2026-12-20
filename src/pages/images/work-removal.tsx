import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import {
  ModalContent,
  ModalDescription,
  ModalRoot,
  ModalTitle,
} from '@/components/ui/modal-primitives'
import { useDeletionImpact } from '@/hooks/use-artwork-request'
import { ns, WorkError } from '@/pages/images/work-feedback'

interface Props {
  work: string
  version?: string
  close: () => void
  remove: (revision: number) => void
  pending: boolean
  error: unknown
}
export function WorkRemoval({
  work,
  version,
  close,
  remove,
  pending,
  error,
}: Props) {
  const { t } = useTranslation()
  const { data, isError, refetch } = useDeletionImpact(work, version)
  const title = t(ns + (version ? 'deleteVersion' : 'deleteWork'))
  const notes = data && (
    <div className="grid gap-space-sm">
      <p>{t(ns + 'impact', { ...data })}</p>
      <p className="text-xs text-fg-muted">{t(ns + 'retain')}</p>
      {!!error && <WorkError error={error} />}
    </div>
  )
  if (
    !data ||
    data.affects_primary ||
    data.pending_tasks ||
    data.templates ||
    data.project_assets
  )
    return (
      <ModalRoot
        open
        onOpenChange={(open) => {
          if (!open) close()
        }}
      >
        <ModalContent className="flex max-w-md flex-col gap-space-md p-space-lg">
          <ModalTitle className="text-lg font-semibold">{title}</ModalTitle>
          <ModalDescription className="text-sm text-fg-muted">
            {t(
              isError
                ? ns + 'loadError'
                : !data
                  ? 'common.loading'
                  : data.project_assets
                    ? ns + 'errors.asset_in_use'
                    : data.templates
                      ? ns + 'errors.template_in_use'
                      : data.affects_primary
                        ? ns + 'errors.primary_in_use'
                        : ns + 'errors.artwork_busy',
            )}
          </ModalDescription>
          <div className="text-sm">{notes}</div>
          <div className="flex justify-end gap-space-sm">
            {((!data?.affects_primary && !isError && data) || isError) && (
              <Button
                type="button"
                variant="outline"
                onClick={() => void refetch()}
              >
                {t('common.refresh')}
              </Button>
            )}
            <Button type="button" onClick={close}>
              {t('common.close')}
            </Button>
          </div>
        </ModalContent>
      </ModalRoot>
    )
  return (
    <ConfirmDialog
      open
      title={title}
      description={t(ns + (version ? 'versionImpact' : 'workImpact'))}
      variant="destructive"
      pending={pending}
      confirmLabel={t('common.delete')}
      onOpenChange={(open) => {
        if (!open) close()
      }}
      onConfirm={() => remove(data.revision)}
    >
      {notes}
    </ConfirmDialog>
  )
}
