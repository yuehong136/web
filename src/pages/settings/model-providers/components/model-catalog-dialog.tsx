import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { BookOpen } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { lazyPanel } from '@/components/ui/lazy-panel'

const CatalogBrowser = lazyPanel<{ requiredCapability?: string }>(async () => ({
  default: (await import('./model-catalog-browser')).CatalogBrowser,
}))

export function ModelCatalogDialog() {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  return (
    <>
      <Button
        ref={trigger}
        variant="outline"
        size="sm"
        aria-label={t('settings.models.modelCatalog.title')}
        onClick={() => setOpen(true)}
      >
        <BookOpen aria-hidden className="size-icon-sm" />
        <span className="hidden sm:inline">
          {t('settings.models.modelCatalog.title')}
        </span>
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          modal
          size="lg"
          returnFocusRef={trigger}
          className="h-[min(42rem,85dvh)]"
        >
          <DialogHeader>
            <DialogTitle>{t('settings.models.modelCatalog.title')}</DialogTitle>
            <DialogDescription>
              {t('settings.models.modelCatalog.hint')}
            </DialogDescription>
          </DialogHeader>
          {open && <CatalogBrowser />}
        </DialogContent>
      </Dialog>
    </>
  )
}
