import { useTranslation } from 'react-i18next'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  type DialogContentProps,
} from '@/components/ui/dialog'
import { lazyPanel } from '@/components/ui/lazy-panel'

const prefix = 'settings.models.imageUsage'
const UsageBrowser = lazyPanel(async () => ({
  default: (await import('./image-usage-browser')).ImageUsageBrowser,
}))

export function ImageUsageDialog({
  open,
  onOpenChange,
  returnFocusRef,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  returnFocusRef: DialogContentProps['returnFocusRef']
}) {
  const { t } = useTranslation()
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        modal
        size="lg"
        returnFocusRef={returnFocusRef}
        className="max-h-[85dvh]"
      >
        <DialogHeader>
          <DialogTitle>{t(`${prefix}.title`)}</DialogTitle>
          <DialogDescription>{t(`${prefix}.hint`)}</DialogDescription>
        </DialogHeader>
        {open && <UsageBrowser />}
      </DialogContent>
    </Dialog>
  )
}
