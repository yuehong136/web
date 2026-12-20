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
import { productLocaleRuntime } from '@/locales/i18n'
import { LocaleResourceBoundary } from '@/locales/locale-boundary'

const CatalogBrowser = lazyPanel<{ requiredCapability?: string }>(async () => ({
  default: (
    await import('@/pages/settings/model-providers/components/model-catalog-browser')
  ).CatalogBrowser,
}))

export function ImageModelCatalog() {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  return (
    <>
      <Button
        ref={trigger}
        type="button"
        variant="ghost"
        size="icon"
        aria-haspopup="dialog"
        aria-label={t('studio.images.catalog')}
        title={t('studio.images.catalog')}
        onClick={() => setOpen(true)}
      >
        <BookOpen />
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          modal
          size="lg"
          returnFocusRef={trigger}
          className="h-[min(42rem,85dvh)]"
        >
          <DialogHeader>
            <DialogTitle>{t('studio.images.catalog')}</DialogTitle>
            <DialogDescription>
              {t('studio.images.catalogHint')}
            </DialogDescription>
          </DialogHeader>
          {open && (
            <LocaleResourceBoundary
              runtime={productLocaleRuntime}
              namespaces={['settings']}
            >
              <CatalogBrowser requiredCapability="image_generation" />
            </LocaleResourceBoundary>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
