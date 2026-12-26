import { useEffect, useEffectEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { useLeaveGuard } from '@/hooks/use-leave-guard'
import { commitOpenNote } from '../canvas/canvas-state'
import { isDraftDirty } from '../draft'

/** What is still being typed in a note counts as well. */
function hasUnsavedWork() {
  commitOpenNote()
  return isDraftDirty()
}

/** Saves the draft on the way out, and asks only when that did not work. */
export function LeaveAgentDialog({ save }: { save: () => Promise<boolean> }) {
  const { t } = useTranslation()
  const { held, stay, leave } = useLeaveGuard(hasUnsavedWork)
  const [failed, setFailed] = useState(false)

  // The second call covers an edit made while the first was on its way.
  const saveAll = useEffectEvent(async () => (await save()) && save())
  const finish = useEffectEvent((saved: boolean) =>
    saved ? leave() : setFailed(true),
  )
  useEffect(() => {
    if (!held) return
    let gone = false
    void saveAll().then((saved) => {
      if (!gone) finish(saved)
    })
    return () => {
      gone = true
      setFailed(false)
    }
  }, [held])

  return (
    <ConfirmDialog
      open={held && failed}
      onOpenChange={(open) => {
        if (!open) stay()
      }}
      onConfirm={leave}
      title={t('agent.editor.leave.title')}
      description={t('agent.editor.leave.description')}
      cancelLabel={t('agent.editor.leave.stay')}
      confirmLabel={t('agent.editor.leave.discard')}
      variant="destructive"
    />
  )
}
