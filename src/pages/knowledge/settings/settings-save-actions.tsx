import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Save, Undo2 } from 'lucide-react'
import { StatusDot } from '@/components/patterns/status-dot'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { useLeaveGuard } from '@/hooks/use-leave-guard'

interface SettingsSaveActionsProps {
  /** The form the save button submits. */
  formId: string
  dirty: boolean
  saving: boolean
  onDiscard: () => void
}

/** Save and discard for the settings, and the question before edits are lost. */
export function SettingsSaveActions({
  formId,
  dirty,
  saving,
  onDiscard,
}: SettingsSaveActionsProps) {
  const { t } = useTranslation()
  const [discarding, setDiscarding] = useState(false)
  const leaving = useLeaveGuard(dirty)
  return (
    <>
      <output aria-live="polite" className={dirty ? 'flex' : 'sr-only'}>
        {dirty ? (
          <StatusDot
            tone="warning"
            label={
              <span className="max-sm:sr-only">
                {t('knowledge.common.unsaved.label')}
              </span>
            }
          />
        ) : null}
      </output>
      <Button
        type="button"
        variant="ghost"
        onClick={() => setDiscarding(true)}
        disabled={!dirty || saving}
      >
        {/* On a phone the title keeps its place in the same row. */}
        <Undo2 className="size-icon-sm sm:hidden" aria-hidden="true" />
        <span className="max-sm:sr-only">
          {t('knowledge.common.unsaved.discard')}
        </span>
      </Button>
      <Button
        type="submit"
        form={formId}
        loading={saving}
        disabled={!dirty}
        leftIcon={<Save className="size-icon-sm" aria-hidden="true" />}
      >
        {t('knowledge.common.save')}
      </Button>
      <ConfirmDialog
        open={discarding}
        onOpenChange={setDiscarding}
        title={t('knowledge.common.unsaved.title')}
        description={t('knowledge.settings.discardDescription')}
        cancelLabel={t('knowledge.common.unsaved.keep')}
        confirmLabel={t('knowledge.common.unsaved.discard')}
        variant="destructive"
        onConfirm={onDiscard}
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
}
