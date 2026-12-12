import { useTranslation } from 'react-i18next'
import { useReturnFocus } from '@/components/chat/use-return-focus'
import { ContextPanel } from '@/components/patterns/context-panel'
import { Button } from '@/components/ui/button'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from '@/components/ui/sheet'
import type { SearchSettingsFieldsProps } from './SearchSettingsSheet'
import { lazyPanel } from '@/components/ui/lazy-panel'

const SearchSettingsFields = lazyPanel(() => import('./SearchSettingsSheet'))

interface SearchSettingsDrawerProps extends SearchSettingsFieldsProps {
  onOpenChange: (open: boolean) => void
  onSave: () => void
  isSaving: boolean
  isDirty: boolean
}

/** Keep the sheet shell and return target stable while its form loads.
 * The portal mounts its children on first open and owns the exit transition.
 * The page owns the draft, even when a loading sheet closes. */
export function SearchSettingsDrawer({
  onOpenChange,
  onSave,
  isSaving,
  isDirty,
  ...fields
}: SearchSettingsDrawerProps) {
  const { t } = useTranslation()
  const returnFocus = useReturnFocus()
  return (
    <Sheet open={fields.open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        showCloseButton={false}
        className="h-full w-full overflow-hidden bg-surface p-0 sm:max-w-lg"
        {...returnFocus}
      >
        <ContextPanel
          width="full"
          title={
            <SheetTitle asChild>
              <span>{t('searchPage.settings.title')}</span>
            </SheetTitle>
          }
          description={
            <SheetDescription>
              {t('searchPage.settings.description')}
            </SheetDescription>
          }
          onClose={() => onOpenChange(false)}
          closeLabel={t('searchPage.workspace.closeSettings')}
          footer={
            <Button
              className="w-full"
              loading={isSaving}
              onClick={onSave}
              disabled={isSaving || !isDirty}
            >
              {t('searchPage.settings.save')}
            </Button>
          }
        >
          <SearchSettingsFields {...fields} />
        </ContextPanel>
      </SheetContent>
    </Sheet>
  )
}
