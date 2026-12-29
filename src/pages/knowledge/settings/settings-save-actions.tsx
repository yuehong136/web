import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Save, Undo2 } from 'lucide-react'
import type { HeaderAction } from '@/components/patterns/header-actions'
import { StatusDot } from '@/components/patterns/status-dot'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { useLeaveGuard } from '@/hooks/use-leave-guard'

interface SettingsSaveActionsOptions {
  /** The form the save button submits. */
  formId: string
  dirty: boolean
  saving: boolean
  onDiscard: () => void
}

/**
 * Save, discard and the unsaved note for the page head, plus the questions
 * asked before edits are lost: render `dialogs` anywhere in the page.
 */
export function useSettingsSaveActions({
  formId,
  dirty,
  saving,
  onDiscard,
}: SettingsSaveActionsOptions) {
  const { t } = useTranslation()
  const [discarding, setDiscarding] = useState(false)
  const leaving = useLeaveGuard(dirty)
  const status = dirty ? (
    <StatusDot tone="warning" label={t('knowledge.common.unsaved.label')} />
  ) : null
  const actions: HeaderAction[] = [
    {
      key: 'discard',
      label: t('knowledge.common.unsaved.discard'),
      phoneIcon: <Undo2 aria-hidden="true" />,
      variant: 'ghost',
      disabled: !dirty || saving,
      onSelect: () => setDiscarding(true),
    },
    {
      key: 'save',
      label: t('knowledge.common.save'),
      icon: <Save aria-hidden="true" />,
      primary: true,
      form: formId,
      pending: saving,
      disabled: !dirty,
    },
  ]
  const dialogs = (
    <>
      <ConfirmDialog
        open={discarding}
        onOpenChange={setDiscarding}
        title={t('knowledge.common.unsaved.title')}
        description={t('knowledge.settings.discardDescription')}
        cancelLabel={t('knowledge.common.unsaved.keep')}
        confirmLabel={t('knowledge.common.unsaved.discard')}
        variant="destructive"
        onConfirm={() => {
          onDiscard()
          setDiscarding(false)
        }}
      />
      <ConfirmDialog
        open={leaving.held}
        onOpenChange={(open) => {
          if (!open) leaving.stay()
        }}
        title={t('knowledge.settings.leave.title')}
        description={t('knowledge.settings.leave.description')}
        cancelLabel={t('knowledge.common.unsaved.keep')}
        confirmLabel={t('knowledge.settings.leave.confirm')}
        variant="destructive"
        onConfirm={leaving.leave}
      />
    </>
  )
  return { status, actions, dialogs }
}
