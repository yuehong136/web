import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Info, X } from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { ROUTES } from '@/constants'

interface ChunkingScopeNoteProps {
  datasetId: string
  /** Documents that were there before the settings changed. */
  documentCount: number
  onDismiss: () => void
}

/**
 * Saved chunking settings are copied to a document when it is added; the ones
 * that are there keep their own. Stays until the reader puts it away.
 */
export function ChunkingScopeNote({
  datasetId,
  documentCount,
  onDismiss,
}: ChunkingScopeNoteProps) {
  const { t } = useTranslation()
  return (
    <Alert
      variant="info"
      className="flex shrink-0 animate-in items-start gap-space-sm rounded-none border-x-0 border-t-0 px-space-md text-sm duration-(--motion-panel) ease-(--ease-out) fade-in-0 slide-in-from-top-2 motion-reduce:animate-none"
    >
      <Info className="mt-space-2xs size-icon-sm shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="font-medium">
          {t('knowledge.settings.chunkingNote.title')}
        </p>
        <p className="text-fg">
          {t('knowledge.settings.chunkingNote.description', {
            count: documentCount,
          })}{' '}
          <Link
            to={`${ROUTES.KNOWLEDGE}/${datasetId}/documents`}
            className="font-medium text-accent-fg underline-offset-4 hover:underline"
          >
            {t('knowledge.settings.chunkingNote.link')}
          </Link>
        </p>
      </div>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={t('knowledge.settings.chunkingNote.dismiss')}
        onClick={onDismiss}
      >
        <X aria-hidden="true" />
      </Button>
    </Alert>
  )
}
