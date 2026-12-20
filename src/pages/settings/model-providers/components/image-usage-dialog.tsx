import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Activity } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { lazyPanel } from '@/components/ui/lazy-panel'

const prefix = 'settings.models.imageUsage'
const UsageBrowser = lazyPanel(async () => ({
  default: (await import('./image-usage-browser')).ImageUsageBrowser,
}))

export function ImageUsageDialog() {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  return (
    <>
      <Button
        ref={trigger}
        variant="outline"
        size="sm"
        onClick={() => setOpen(true)}
        aria-label={t(`${prefix}.title`)}
      >
        <Activity aria-hidden className="size-icon-sm" />
        <span className="hidden sm:inline">{t(`${prefix}.title`)}</span>
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          modal
          size="lg"
          returnFocusRef={trigger}
          className="max-h-[85dvh]"
        >
          <DialogHeader>
            <DialogTitle>{t(`${prefix}.title`)}</DialogTitle>
            <DialogDescription>{t(`${prefix}.hint`)}</DialogDescription>
          </DialogHeader>
          {open && <UsageBrowser />}
        </DialogContent>
      </Dialog>
    </>
  )
}
