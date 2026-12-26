import { useTranslation } from 'react-i18next'
import { Upload } from 'lucide-react'
import { preloadUploads } from '../../uploads/load'

/**
 * The strip above the documents: opens the upload dialog, and says that files
 * can be dropped anywhere on the page.
 */
export function DocumentDropHint({ onUpload }: { onUpload: () => void }) {
  const { t } = useTranslation()
  return (
    <button
      type="button"
      data-slot="document-drop-hint"
      onClick={onUpload}
      onPointerEnter={preloadUploads}
      onFocus={preloadUploads}
      className="mx-space-md mb-space-sm hidden shrink-0 items-center gap-space-sm rounded-radius-lg border border-dashed border-accent-soft bg-accent-soft px-space-base py-space-sm text-left text-sm text-fg-muted outline-hidden transition-colors hover:border-line-focus focus-visible:ring-2 focus-visible:ring-line-focus sm:flex"
    >
      <Upload className="size-icon-md shrink-0 text-accent-fg" aria-hidden />
      <span className="min-w-0 truncate">
        {t('knowledge.documents.dropHint.idle')}
      </span>
      <span className="hidden min-w-0 truncate text-xs text-fg-subtle lg:inline">
        {t('knowledge.documents.dropHint.formats')}
      </span>
    </button>
  )
}
