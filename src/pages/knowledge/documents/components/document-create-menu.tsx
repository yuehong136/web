import { lazy, Suspense, useRef, useState } from 'react'
import { FolderOpen, FilePlus2, Globe2, Plus, Upload } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { DocumentCreationMode } from '@/api/knowledge-rest'
import { preloadUploads } from '../../uploads/load'

const LibraryDialog = lazy(() =>
  import('./library-dialog').then(({ LibraryDialog }) => ({
    default: LibraryDialog,
  })),
)

interface DocumentCreateMenuProps {
  dataset?: { id: string; name: string }
  onOpenUpload: () => void
  onOpenCreate: (
    mode: DocumentCreationMode.WEB | DocumentCreationMode.EMPTY,
  ) => void
}

export function DocumentCreateMenu({
  dataset,
  onOpenUpload,
  onOpenCreate,
}: DocumentCreateMenuProps) {
  const { t } = useTranslation()

  const [library, open] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            ref={trigger}
            aria-label={t('documentCreate.menu')}
            onPointerEnter={preloadUploads}
            onFocus={preloadUploads}
            className="phone-head-action max-sm:px-space-sm"
          >
            <Plus className="size-icon-sm" aria-hidden="true" />
            <span className="hidden sm:inline">{t('documentCreate.menu')}</span>
            <span className="phone-head-label sm:hidden">
              {t('common.add')}
            </span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="right">
          <DropdownMenuItem onClick={onOpenUpload}>
            <Upload aria-hidden="true" />
            {t('documentCreate.uploadFile')}
          </DropdownMenuItem>
          {dataset && (
            <DropdownMenuItem onClick={() => open(true)}>
              <FolderOpen aria-hidden />
              {t('knowledge.library.title')}
            </DropdownMenuItem>
          )}
          <DropdownMenuItem
            onClick={() => onOpenCreate(DocumentCreationMode.WEB)}
          >
            <Globe2 aria-hidden="true" />
            {t('documentCreate.fromWeb')}
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => onOpenCreate(DocumentCreationMode.EMPTY)}
          >
            <FilePlus2 aria-hidden="true" />
            {t('documentCreate.blank')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {library && dataset && (
        <Suspense fallback={<output>{t('knowledge.common.loading')}</output>}>
          <LibraryDialog
            key={dataset.id}
            dataset={dataset}
            trigger={trigger}
            close={() => open(false)}
          />
        </Suspense>
      )}
    </>
  )
}
