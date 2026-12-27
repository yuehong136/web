import { useTranslation } from 'react-i18next'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { useLeaveGuard } from '@/hooks/use-leave-guard'

/** Asks before the settings page is left with changes that are not saved. */
export function MemorySettingsLeave({ unsaved }: { unsaved: boolean }) {
  const { t } = useTranslation()
  const leaving = useLeaveGuard(unsaved)
  return (
    <ConfirmDialog
      open={leaving.held}
      onOpenChange={(open) => {
        if (!open) leaving.stay()
      }}
      title={t('memory.workspace.leave.title')}
      description={t('memory.workspace.leave.description')}
      cancelLabel={t('memory.workspace.leave.stay')}
      confirmLabel={t('memory.workspace.leave.confirm')}
      variant="destructive"
      onConfirm={leaving.leave}
    />
  )
}
