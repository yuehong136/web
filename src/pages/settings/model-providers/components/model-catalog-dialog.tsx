import { useTranslation } from 'react-i18next'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  type DialogContentProps,
} from '@/components/ui/dialog'
import { lazyPanel } from '@/components/ui/lazy-panel'

const CatalogBrowser = lazyPanel<{ requiredCapability?: string }>(async () => ({
  default: (await import('./model-catalog-browser')).CatalogBrowser,
}))

export function ModelCatalogDialog({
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
  )
}
