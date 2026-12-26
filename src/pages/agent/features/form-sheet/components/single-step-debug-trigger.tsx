import { Button } from '@/components/ui/button'
import { CirclePlay } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { SingleStepDebugSheet } from './single-step-debug-sheet'

interface SingleStepDebugTriggerProps {
  visible: boolean
  canvasId?: string
  componentId?: string
}

export function SingleStepDebugTrigger({
  visible,
  canvasId,
  componentId,
}: SingleStepDebugTriggerProps) {
  const [open, setOpen] = useState(false)
  const { t } = useTranslation()

  if (!visible || !canvasId || !componentId) {
    return null
  }

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        className="shrink-0 text-fg-muted hover:text-fg"
        onClick={() => setOpen(true)}
        aria-label={t('flow.singleStepDebug', 'Single-step debug')}
        title={t('flow.singleStepDebug', 'Single-step debug')}
      >
        <CirclePlay className="size-4" />
      </Button>

      <SingleStepDebugSheet
        open={open}
        canvasId={canvasId}
        componentId={componentId}
        onClose={() => setOpen(false)}
      />
    </>
  )
}
